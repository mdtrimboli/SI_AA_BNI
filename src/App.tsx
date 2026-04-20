import React, { useState, useEffect, useRef, useMemo } from 'react';
import ForceGraph3D from 'react-force-graph-3d';
import { motion, AnimatePresence } from 'motion/react';
import { forceCollide } from 'd3-force-3d';
import SpriteText from 'three-spritetext';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  StepForward, 
  Settings, 
  Table as TableIcon, 
  Network as GraphIcon,
  ChevronRight,
  Zap,
  Target,
  Search,
  Focus,
  XCircle,
  Moon,
  Sun
} from 'lucide-react';
import { GraphData, AlgorithmType, SearchStep } from './types';
import { searchGenerator } from './algorithms';

// --- Utils ---
const generateRandomGraph = (nodeCount: number): GraphData => {
  const nodes = Array.from({ length: nodeCount }, (_, i) => ({
    id: `${i}`,
    name: `Node ${i}`,
  }));

  const links: { source: string; target: string; cost?: number }[] = [];
  
  const addLink = (s: string, t: string) => {
    if (s === t) return;
    const exists = links.some(l => 
      (l.source === s && l.target === t) || (l.source === t && l.target === s)
    );
    if (!exists) links.push({ source: s, target: t, cost: Math.floor(Math.random() * 9) + 1 });
  };

  // Ensure high-level connectivity (simple ring-like base)
  for (let i = 0; i < nodeCount; i++) {
    const targetId = (i + 1) % nodeCount;
    addLink(`${i}`, `${targetId}`);
  }
  
  // Add random cross-edges for complexity
  const randomEdges = Math.floor(nodeCount * 0.8);
  for (let i = 0; i < randomEdges; i++) {
    const s = Math.floor(Math.random() * nodeCount);
    const t = Math.floor(Math.random() * nodeCount);
    addLink(`${s}`, `${t}`);
  }

  return { nodes, links };
};

export default function App() {
  const [nodeCount, setNodeCount] = useState(20);
  const [graphData, setGraphData] = useState<GraphData>(() => generateRandomGraph(20));
  const [algorithm, setAlgorithm] = useState<AlgorithmType>('BFS');
  const [startNode, setStartNode] = useState('0');
  const [targetNode, setTargetNode] = useState('10');
  const [depthLimit, setDepthLimit] = useState(5);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(500);
  const [currentStep, setCurrentStep] = useState<SearchStep | null>(null);
  const [history, setHistory] = useState<SearchStep[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isConfigOpen, setIsConfigOpen] = useState(true);
  const [showOverlay, setShowOverlay] = useState(false);
  const [isGraphDarkTheme, setIsGraphDarkTheme] = useState(false);

  // Navigation state for trackpad users
  const [navAngles, setNavAngles] = useState({ yaw: 0, pitch: 0, distance: 800 });

  const generatorRef = useRef<Generator<SearchStep> | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const fgRef = useRef<any>();

  const isGoalReached = !!currentStep?.found;
  const isSearchExhausted = currentStep !== null && !currentStep.found && currentStep.frontier.length === 0 && currentStep.iteration > 0;
  const isFinished = isGoalReached || isSearchExhausted;

  // UseEffect to add collision force to prevent node overlap
  useEffect(() => {
    if (fgRef.current) {
        // Add collision force: nodes won't overlap
        // Radius should be slightly larger than the node visual size
        fgRef.current.d3Force('collide', forceCollide(15)); 
        // Also increase link strength slightly for better layout
        fgRef.current.d3Force('link').distance(50);
    }
  }, [graphData]); // Re-apply if graph changes

  useEffect(() => {
    if (fgRef.current && isFinished) {
        setShowOverlay(true);
    }
  }, [isFinished]);

  // Update camera based on navigation sliders
  useEffect(() => {
    if (fgRef.current) {
      const distance = navAngles.distance;
      const x = distance * Math.sin(navAngles.yaw) * Math.cos(navAngles.pitch);
      const y = distance * Math.sin(navAngles.pitch);
      const z = distance * Math.cos(navAngles.yaw) * Math.cos(navAngles.pitch);
      fgRef.current.cameraPosition({ x, y, z });
    }
  }, [navAngles]);

  const handleRecenter = () => {
    if (fgRef.current) {
      // Instead of conflicting with the state, just change the state with a valid default zoom
      setNavAngles({ yaw: 0, pitch: 0, distance: 800 });
      // Reset the lookAt just in case user panned it manually 
      fgRef.current.cameraPosition({ x: 0, y: 0, z: 800 }, { x: 0, y: 0, z: 0 }, 400);
    }
  };

  const handleGenerateValues = () => {
    const newGraph = generateRandomGraph(nodeCount);
    setGraphData(newGraph);
    resetSearch();
  };

  const resetSearch = () => {
    setIsPlaying(false);
    setCurrentStep(null);
    setHistory([]);
    generatorRef.current = null;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  };

  const nextStep = () => {
    if (!generatorRef.current) {
      generatorRef.current = searchGenerator(graphData, startNode, targetNode, algorithm, depthLimit);
    }
    const result = generatorRef.current.next();
    if (!result.done) {
      setCurrentStep(result.value);
      setHistory(prev => [...prev, result.value]);
      return true;
    } else {
      setIsPlaying(false);
      return false;
    }
  };

  useEffect(() => {
    if (isPlaying) {
      const run = () => {
        const hasNext = nextStep();
        if (hasNext) {
          timeoutRef.current = setTimeout(run, playbackSpeed);
        }
      };
      timeoutRef.current = setTimeout(run, playbackSpeed);
    } else {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    }
    return () => { if (timeoutRef.current) clearTimeout(timeoutRef.current); };
  }, [isPlaying, playbackSpeed]);

  const togglePlayback = () => {
    if (isFinished) {
      resetSearch();
    }
    setIsPlaying(!isPlaying);
  };

  // --- Visual Mapping ---
  const nodeColor = (node: any) => {
    if (currentStep?.path?.includes(node.id)) return '#059669'; // Solution path - Deep Emerald
    if (currentStep?.currentNode === node.id) return '#ea580c'; // Current active - Deep Orange/Amber
    if (currentStep?.frontier.includes(node.id)) return '#2563eb'; // Frontier - Royal Blue
    if (currentStep?.expandedSequence.includes(node.id)) return '#4b5563'; // Visited nodes - Dark Gray
    if (node.id === startNode) return '#059669'; // Start node
    if (node.id === targetNode) return '#dc2626'; // Goal node
    return '#d1d5db'; // Unvisited - Light Gray
  };

  const nodeVal = (node: any) => {
    if (currentStep?.path?.includes(node.id)) return 10;
    if (currentStep?.currentNode === node.id) return 12;
    if (node.id === startNode || node.id === targetNode) return 10;
    return 6;
  };

  return (
    <div className="flex flex-col min-h-screen bg-projection-bg text-projection-ink font-projection-sans">
      {/* Projection Header - Light Contrast */}
      <header className="p-6 border-b border-projection-dim flex flex-wrap gap-4 justify-between items-end bg-white z-30 shadow-sm">
        <div className="title-block">
          <h1 className="text-4xl font-black tracking-tighter leading-none uppercase text-black">
            Búsqueda No informada
          </h1>
          <p className="text-[10px] tracking-[0.3em] uppercase text-projection-muted mt-2 font-projection-mono font-bold">
            Laboratorio de Sistemas Inteligentes (FICA - UNSL)
          </p>
        </div>
        <div className="flex gap-4 mb-1">
          <div className="flex flex-col items-end">
            <span className="text-[10px] uppercase text-projection-muted font-bold tracking-widest">Current State</span>
            <span className="font-projection-mono text-projection-accent text-sm font-bold">
              {isGoalReached ? 'GOAL_REACHED' : isSearchExhausted ? 'NO_SOLUTION_FOUND' : isPlaying ? 'ALGORITHM_RUNNING' : 'SYSTEM_READY'}
            </span>
          </div>
          <div className="flex flex-col items-end border-l border-projection-dim pl-4">
            <span className="text-[10px] uppercase text-projection-muted font-bold tracking-widest">Execution Steps</span>
            <span className="font-projection-mono text-sm font-bold">{currentStep?.iteration || 0}</span>
          </div>
        </div>
      </header>

      <div className="flex-1 flex flex-col xl:flex-row p-6 gap-6 overflow-auto items-stretch">
        {/* Sidebar Controls - High Contrast Light Style */}
        <motion.aside 
          initial={false}
          animate={{ opacity: isSidebarOpen ? 1 : 0, width: isSidebarOpen ? "auto" : 0, flexBasis: isSidebarOpen ? "350px" : 0 }}
          className="relative flex flex-col gap-6 z-20 shrink-0 w-full xl:w-auto"
          style={{ overflow: 'hidden' }}
        >
          <div className="flex flex-col gap-6 h-full w-full xl:w-[350px] pr-2">
            {/* Configuration Panel Toggle */}
            <div className="flex justify-between items-center bg-white border border-projection-dim p-4 rounded-xl shadow-sm">
                <span className="text-xs font-bold uppercase tracking-widest text-black">Configuration</span>
                <button 
                  onClick={() => setIsConfigOpen(!isConfigOpen)}
                  className="p-1 hover:bg-projection-surface rounded text-projection-muted hover:text-black transition-colors"
                >
                  <ChevronRight className={`w-4 h-4 transform transition-transform ${isConfigOpen ? 'rotate-90' : ''}`} />
                </button>
            </div>

            {/* Configuration Panel */}
            <AnimatePresence>
              {isConfigOpen && (
                <motion.section 
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="bg-white border border-projection-dim p-6 rounded-xl space-y-6 shadow-sm overflow-hidden"
                >
                  <div className="grid grid-cols-1 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] uppercase text-projection-muted font-bold">Algorithm</label>
                      <select 
                        value={algorithm}
                        onChange={(e) => { setAlgorithm(e.target.value as AlgorithmType); resetSearch(); }}
                        className="w-full bg-projection-surface border border-projection-dim rounded p-2 text-xs appearance-none font-projection-mono text-black outline-none focus:border-projection-accent transition-colors"
                      >
                        <option value="BFS">BFS (Breadth First)</option>
                        <option value="DFS">DFS (Depth First)</option>
                        <option value="DLS">DLS (Depth Limited)</option>
                        <option value="UCS">UCS (Uniform Cost Search)</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] uppercase text-projection-muted font-bold">Node Density</label>
                      <div className="flex items-center gap-3">
                        <input 
                          type="range" min="10" max="100" 
                          value={nodeCount} 
                          onChange={(e) => setNodeCount(parseInt(e.target.value))}
                          className="flex-1 accent-projection-accent"
                        />
                        <span className="font-projection-mono text-xs w-6 font-bold">{nodeCount}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase text-projection-muted font-bold">Start ID</label>
                      <input 
                        type="text" value={startNode} 
                        onChange={e => setStartNode(e.target.value)}
                        className="w-full bg-projection-surface border border-projection-dim p-2 text-xs font-projection-mono text-black outline-none focus:border-projection-accent rounded"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase text-projection-muted font-bold">Target ID</label>
                      <input 
                        type="text" value={targetNode} 
                        onChange={e => setTargetNode(e.target.value)}
                        className="w-full bg-projection-surface border border-projection-dim p-2 text-xs font-projection-mono text-black outline-none focus:border-projection-accent rounded"
                      />
                    </div>
                  </div>
                  
                  {algorithm === 'DLS' && (
                  <div className="grid grid-cols-1 gap-4">
                     <div className="space-y-1">
                      <label className="text-[10px] uppercase text-projection-muted font-bold">Depth Limit</label>
                      <input 
                        type="number" min="0" value={depthLimit} 
                        onChange={e => setDepthLimit(parseInt(e.target.value) || 0)}
                        className="w-full bg-projection-surface border border-projection-dim p-2 text-xs font-projection-mono text-black outline-none focus:border-projection-accent rounded"
                      />
                    </div>
                  </div>
                  )}

                  <div className="flex gap-2">
                    <button 
                      onClick={handleGenerateValues}
                      className="flex-1 bg-projection-accent hover:bg-blue-700 text-white text-[10px] font-bold uppercase tracking-widest py-3 rounded transition-colors shadow-sm"
                    >
                      Generate Graph
                    </button>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>

            {/* Playback Controls Panel */}
            <section className="bg-white border border-projection-dim p-6 rounded-xl space-y-4 shadow-sm shrink-0">
               <h3 className="text-xs font-bold uppercase tracking-widest mb-4 border-b border-projection-dim pb-2 text-black">
                Execution Control
              </h3>

              <div className="flex gap-2">
                <button 
                  onClick={togglePlayback}
                  disabled={currentStep?.found}
                  className="flex-1 py-3 bg-projection-surface border border-projection-dim hover:bg-white text-[10px] font-bold uppercase tracking-widest rounded transition-all flex items-center justify-center gap-2 group disabled:opacity-30 text-black"
                >
                  {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
                  <span>{isPlaying ? 'Pause' : 'Start Search'}</span>
                </button>

                <button 
                  onClick={nextStep}
                  disabled={isPlaying || currentStep?.found}
                  className="p-3 bg-projection-surface border border-projection-dim hover:bg-white rounded transition-all disabled:opacity-30 text-black"
                >
                  <StepForward className="w-3 h-3" />
                </button>

                <button 
                  onClick={resetSearch}
                  className="p-3 bg-projection-surface border border-projection-dim hover:bg-white rounded transition-all text-black"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] uppercase text-projection-muted font-bold">Playback Speed: {playbackSpeed}ms</label>
                <input 
                  type="range" min="50" max="2000" step="50"
                  value={playbackSpeed} 
                  onChange={(e) => setPlaybackSpeed(parseInt(e.target.value))}
                  className="w-full accent-projection-accent"
                />
              </div>
            </section>
          </div>
        </motion.aside>

        {/* Main Viewport - Centered and Contained Graph */}
        <main className="flex-1 flex flex-col justify-center items-center bg-projection-surface rounded-xl relative overflow-hidden py-4 w-full min-h-[500px]">
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="absolute left-4 top-4 z-30 p-2 bg-white border border-projection-dim rounded hover:border-projection-accent transition-all text-black shadow-md"
            title="Toggle Left Sidebar"
          >
            <ChevronRight className={`w-4 h-4 transform transition-transform ${isSidebarOpen ? 'rotate-180' : ''}`} />
          </button>

          {/* Graph Container */}
          <div className={`relative w-full max-w-4xl aspect-[4/3] border border-projection-dim rounded-xl shadow-sm flex flex-col overflow-hidden transition-colors ${isGraphDarkTheme ? 'bg-black' : 'bg-white'}`}>
            <div className="absolute top-4 right-4 z-10 flex gap-2">
              <button 
                  onClick={() => setIsGraphDarkTheme(!isGraphDarkTheme)}
                  className="bg-white/80 backdrop-blur-md p-2 rounded border border-projection-dim hover:bg-projection-surface hover:text-projection-accent text-projection-muted transition-colors shadow-sm"
                  title="Toggle Graph Background Color"
              >
                  {isGraphDarkTheme ? <Sun className="w-4 h-4 text-black" /> : <Moon className="w-4 h-4 text-black" />}
              </button>
              <button 
                  onClick={handleRecenter}
                  className="bg-white/80 backdrop-blur-md p-2 rounded border border-projection-dim hover:bg-projection-surface hover:text-projection-accent text-projection-muted transition-colors shadow-sm"
                  title="Center Graph View"
              >
                  <Focus className="w-4 h-4 text-black" />
              </button>
              <div className="bg-white/80 backdrop-blur-md p-2 rounded text-[10px] border border-projection-dim text-black font-projection-mono font-bold shadow-sm">
                <span className="text-projection-muted uppercase tracking-tighter">Nodes:</span> {graphData.nodes.length}
              </div>
              <div className="bg-white/80 backdrop-blur-md p-2 rounded text-[10px] border border-projection-dim text-black font-projection-mono font-bold shadow-sm">
                <span className="text-projection-muted uppercase tracking-tighter">Edges:</span> {graphData.links.length}
              </div>
            </div>

            <div className="flex-1 relative cursor-move">
              <ForceGraph3D
                ref={fgRef}
                graphData={graphData}
                nodeThreeObject={(node: any) => {
                  const sprite = new SpriteText(node.id);
                  sprite.color = '#ffffff';
                  sprite.backgroundColor = nodeColor(node);
                  sprite.padding = 6;
                  sprite.borderRadius = 8;
                  sprite.textHeight = nodeVal(node) * 1.25; // Render text significantly larger
                  sprite.fontWeight = 'bold';
                  
                  // Make nodes render on top of links unconditionally
                  //@ts-ignore
                  sprite.renderOrder = 999;
                  //@ts-ignore
                  sprite.material.depthTest = false;
                  //@ts-ignore
                  sprite.material.depthWrite = false;
                  //@ts-ignore
                  sprite.material.transparent = true;

                  return sprite;
                }}
                nodeLabel={(node: any) => {
                  let label = `Node ${node.id}`;
                  if (node.id === startNode) label += ' (Start)';
                  if (node.id === targetNode) label += ' (Target)';
                  
                  // Show current algorithmic depth if available in the search space
                  const depth = currentStep?.depths?.[node.id];
                  const costReach = currentStep?.costToReach?.[node.id];
                  
                  if (depth !== undefined) {
                      label = `<div style="text-align:center;">${label}<br/><span style="color:#a1a1aa; font-size:10px;">Algorithmic Depth: ${depth}</span>`;
                      if (algorithm === 'UCS' && costReach !== undefined) {
                         label += `<br/><span style="color:#059669; font-size:10px;">Cost to reach: ${costReach}</span>`;
                      }
                      label += `</div>`;
                  } else {
                      label = `<div style="text-align:center;">${label}<br/><span style="color:#a1a1aa; font-size:10px;">Algorithmic Depth: ?</span></div>`;
                  }
                  return label;
                }}
                //@ts-ignore
                linkWidth={(link: any) => {
                  if (currentStep?.path) {
                      const s = String(typeof link.source === 'object' ? link.source.id : link.source);
                      const t = String(typeof link.target === 'object' ? link.target.id : link.target);
                      const sIdx = currentStep.path.indexOf(s);
                      const tIdx = currentStep.path.indexOf(t);
                      if (sIdx !== -1 && tIdx !== -1 && Math.abs(sIdx - tIdx) === 1) return 8;
                  }
                  return 2.5;
                }}
                //@ts-ignore
                linkColor={(link: any) => {
                  if (currentStep?.path) {
                      const s = String(typeof link.source === 'object' ? link.source.id : link.source);
                      const t = String(typeof link.target === 'object' ? link.target.id : link.target);
                      const sIdx = currentStep.path.indexOf(s);
                      const tIdx = currentStep.path.indexOf(t);
                      if (sIdx !== -1 && tIdx !== -1 && Math.abs(sIdx - tIdx) === 1) return '#059669';
                  }
                  return '#e5e7eb';
                }}
                //@ts-ignore
                linkDirectionalParticles={(link: any) => {
                  if (currentStep?.found && currentStep?.path) {
                      const s = String(typeof link.source === 'object' ? link.source.id : link.source);
                      const t = String(typeof link.target === 'object' ? link.target.id : link.target);
                      const sIdx = currentStep.path.indexOf(s);
                      const tIdx = currentStep.path.indexOf(t);
                      if (sIdx !== -1 && tIdx !== -1 && Math.abs(sIdx - tIdx) === 1) return 8;
                  }
                  return 0;
                }}
                linkDirectionalParticleWidth={4}
                linkDirectionalParticleSpeed={0.015}
                //@ts-ignore
                linkThreeObjectExtend={algorithm === 'UCS'}
                //@ts-ignore
                linkThreeObject={(link: any) => {
                  if (algorithm !== 'UCS') return null;
                  const sprite = new SpriteText(link.cost?.toString() || '1');
                  sprite.color = '#000000'; // Pure black for better contrast
                  sprite.backgroundColor = 'rgba(255, 255, 255, 0.95)';
                  sprite.padding = 3;
                  sprite.borderRadius = 4;
                  sprite.textHeight = 5; // A bit larger
                  sprite.fontWeight = 'bold'; // Bold as requested
                  //@ts-ignore
                  sprite.renderOrder = 10; // Must be lower than 999 (nodes)
                  //@ts-ignore
                  sprite.material.depthTest = false;
                  //@ts-ignore
                  sprite.material.depthWrite = false;
                  return sprite;
                }}
                //@ts-ignore
                linkPositionUpdate={(sprite: any, { start, end }: any) => {
                  if (algorithm !== 'UCS' || !sprite) return;
                  const middlePos = ['x', 'y', 'z'].reduce((acc, c) => ({
                    ...acc,
                    [c]: start[c] + (end[c] - start[c]) / 2 // calc middle point
                  }), {});
                  Object.assign(sprite.position, middlePos);
                }}
                backgroundColor={isGraphDarkTheme ? "#000000" : "#ffffff"}
                showNavInfo={false}
              />

              {/* Navigation Bars for Notebook Users - Re-positioned to avoid overlap */}
              {/* Vertical Bar (Elevation) - Left Side */}
              <div className="absolute left-4 top-1/2 -translate-y-1/2 w-8 flex flex-col items-center justify-center bg-white/80 hover:bg-white backdrop-blur-sm rounded-full border border-projection-dim z-20 transition-all shadow-md py-4">
                  <input 
                      type="range" min={-Math.PI/2.1} max={Math.PI/2.1} step={0.01}
                      value={navAngles.pitch}
                      onChange={(e) => setNavAngles(prev => ({ ...prev, pitch: parseFloat(e.target.value) }))}
                      className="h-24 appearance-none bg-transparent cursor-pointer vertical-slider"
                      style={{ writingMode: 'bt-lr' as any, appearance: 'slider-vertical' }}
                      title="Vertical Rotation"
                  />
                  <span className="text-[8px] font-bold text-projection-muted mt-3 rotate-90 uppercase">Pitch</span>
              </div>

              {/* Orbital Bar - Removed as it causes clutter and is generally easily done by dragging */}
              {/* The user only asked for "Zoom and Rotate", so Pitch/Elevation and Zoom are the easiest to provide as 1D sliders, dragging does the rest */}

              {/* Zoom Controls - Right Side */}
              <div className="absolute right-4 top-1/2 -translate-y-1/2 w-8 flex flex-col items-center gap-4 bg-white/80 hover:bg-white backdrop-blur-sm py-4 rounded-full border border-projection-dim z-20 shadow-md">
                  <button 
                    onClick={() => setNavAngles(prev => ({ ...prev, distance: Math.max(100, prev.distance - 200) }))}
                    className="hover:text-projection-accent text-projection-muted transition-colors"
                    title="Zoom In"
                  >
                    <Zap className="w-3 h-3" />
                  </button>
                  <input 
                      type="range" min="100" max="2500" step="50"
                      value={navAngles.distance}
                      onChange={(e) => setNavAngles(prev => ({ ...prev, distance: parseInt(e.target.value) }))}
                      className="h-24 appearance-none bg-transparent cursor-pointer vertical-slider"
                      style={{ writingMode: 'bt-lr' as any, appearance: 'slider-vertical', direction: 'rtl' }}
                  />
                  <span className="text-[8px] font-bold text-projection-muted mt-1 rotate-90 uppercase">Zoom</span>
              </div>
            </div>

            <div className="p-4 border-t border-projection-dim flex justify-between items-center text-[10px] uppercase tracking-[0.2em] bg-projection-surface text-black font-projection-mono font-bold shrink-0">
              <div className="flex gap-4 text-projection-muted">
                <span>ALGORITHM: {algorithm}</span>
                <span>RENDER: ENGINE_LIGHT_V1</span>
              </div>
              {currentStep?.found && (
                <div className="text-emerald-700 font-black italic">
                  SOLUTION_PATH_ACTIVE // {currentStep.path?.length} HOPS
                </div>
              )}
            </div>
          </div>
        </main>

        {/* Right Sidebar - Execution Log */}
        <aside className="w-full xl:w-[450px] shrink-0 flex flex-col z-20 relative min-h-[400px]">
          <section className="flex-1 bg-white border border-projection-dim rounded-xl flex flex-col overflow-hidden shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-widest p-4 border-b border-projection-dim bg-projection-surface text-black">
              Execution Log
            </h3>
            
            <div className="projection-table-container flex-1 overflow-y-auto">
              <table className="w-full border-collapse">
                <thead className="bg-[#f3f4f6] sticky top-0 z-10">
                  <tr className="text-[10px] uppercase text-projection-muted font-projection-sans tracking-widest font-bold">
                    <th className="p-3 border-b border-projection-dim text-left">Iter</th>
                    <th className="p-3 border-b border-projection-dim text-left">Node</th>
                    <th className="p-3 border-b border-projection-dim text-left">Frontier</th>
                    <th className="p-3 border-b border-projection-dim text-left">Sequence</th>
                  </tr>
                </thead>
                <tbody className="text-[11px] font-projection-mono text-black">
                  <AnimatePresence initial={false}>
                    {history.slice(-25).reverse().map((step) => (
                      <motion.tr 
                        key={step.iteration}
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="border-b border-projection-dim hover:bg-projection-surface transition-colors"
                      >
                        <td className="p-3 text-projection-accent font-bold">{String(step.iteration).padStart(3, '0')}</td>
                        <td className="p-3 font-bold">{step.expandedNode || '-'}</td>
                        <td 
                           className="p-3 truncate max-w-[150px] text-projection-muted cursor-help"
                           title={`[${step.frontier.join(', ')}]`}
                        >
                           [{step.frontier.join(', ')}]
                        </td>
                        <td 
                           className="p-3 truncate max-w-[150px] text-projection-muted cursor-help"
                           title={step.expandedSequence ? `[${step.expandedSequence.join(', ')}]` : ''}
                        >
                           [{step.expandedSequence.join(', ')}]
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          </section>
        </aside>
      </div>

      {/* Results Overlay - Toggleable and Non-Blocking */}
      <AnimatePresence>
        {isFinished && showOverlay && (
            <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 pointer-events-none z-50 flex items-center justify-center bg-white/20 backdrop-blur-[2px]"
            >
                <motion.div 
                    initial={{ translateY: 50, opacity: 0 }}
                    animate={{ translateY: 0, opacity: 1 }}
                    className={`p-12 bg-white border-2 relative overflow-hidden text-center max-w-2xl shadow-2xl pointer-events-auto ${isGoalReached ? 'border-emerald-600' : 'border-red-600'}`}
                >
                    <button 
                      onClick={() => setShowOverlay(false)}
                      className={`absolute top-4 right-4 p-2 bg-projection-dim text-black rounded-full transition-colors ${isGoalReached ? 'hover:bg-emerald-100' : 'hover:bg-red-100'}`}
                      title="Hide Results to see Graph"
                    >
                      <ChevronRight className="w-4 h-4 rotate-90" />
                    </button>

                    <div className={`absolute top-0 left-0 w-full h-2 ${isGoalReached ? 'bg-emerald-600' : 'bg-red-600'}`} />
                    
                    {isGoalReached ? (
                        <Search className="w-16 h-16 text-emerald-600 mx-auto mb-6" />
                    ) : (
                        <XCircle className="w-16 h-16 text-red-600 mx-auto mb-6" />
                    )}
                    
                    <h2 className="text-5xl font-black tracking-tighter text-black mb-2 uppercase italic leading-none">
                        {isGoalReached ? 'Search Complete' : 'Search Exhausted'}
                    </h2>
                    <p className={`text-sm tracking-[0.4em] font-projection-mono font-bold mb-8 uppercase ${isGoalReached ? 'text-emerald-700' : 'text-red-700'}`}>
                        {isGoalReached ? 'SOLUTION_SECURED' : 'NO_SOLUTION_FOUND'}
                    </p>
                    
                    <div className="grid grid-cols-2 gap-12 font-projection-mono text-left py-8 border-y-2 border-projection-dim">
                        <div>
                            <div className="text-[10px] text-projection-muted uppercase mb-1 tracking-widest font-bold">
                                {isGoalReached ? (algorithm === 'UCS' ? 'Final Path Cost' : 'Final Cost (Hops)') : 'Status'}
                            </div>
                            <div className="text-5xl font-black text-black">
                                {isGoalReached ? (algorithm === 'UCS' ? currentStep?.costToReach?.[targetNode] : currentStep?.path?.length) : 'N/A'}
                            </div>
                        </div>
                        <div>
                            <div className="text-[10px] text-projection-muted uppercase mb-1 tracking-widest font-bold">Total Steps</div>
                            <div className="text-5xl font-black text-black">{currentStep?.iteration}</div>
                        </div>
                    </div>

                    <div className="mt-8 text-xs text-projection-muted font-projection-mono tracking-tight bg-projection-surface p-6 rounded border border-projection-dim">
                        <span className="block mb-2 text-black font-bold uppercase tracking-widest text-[10px]">
                            {isGoalReached ? 'Optimal Sequence' : 'Expanded Nodes'}
                        </span>
                        {isGoalReached ? currentStep?.path?.join(' \u2192 ') : currentStep?.expandedSequence?.join(', ')}
                    </div>
                    
                    <div className="mt-6 flex flex-col gap-4">
                        <button 
                            onClick={resetSearch}
                            className={`text-white text-[10px] font-bold uppercase tracking-[0.3em] py-3 rounded transition-colors shadow-md ${isGoalReached ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}`}
                        >
                            Reset System
                        </button>
                        <button 
                            onClick={() => setShowOverlay(false)}
                            className="text-[10px] font-bold uppercase tracking-[0.3em] text-projection-muted hover:text-black transition-colors"
                        >
                            [ Hide Overlay to View Graph ]
                        </button>
                    </div>
                </motion.div>
            </motion.div>
        )}
      </AnimatePresence>

      {/* Button to re-show overlay if hidden */}
      {isFinished && !showOverlay && (
        <button 
          onClick={() => setShowOverlay(true)}
          className={`fixed bottom-20 right-10 z-40 text-white p-4 rounded-full shadow-2xl hover:scale-110 transition-transform font-bold flex items-center gap-2 ${isGoalReached ? 'bg-emerald-600' : 'bg-red-600'}`}
        >
          {isGoalReached ? <Search className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
          <span className="text-[10px] uppercase tracking-widest pr-2">View Results</span>
        </button>
      )}
    </div>
  );
}
