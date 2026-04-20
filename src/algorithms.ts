import { GraphData, SearchStep, AlgorithmType } from './types';

export function* searchGenerator(
  graph: GraphData,
  startId: string,
  targetId: string,
  type: AlgorithmType,
  limit: number = 5
): Generator<SearchStep> {
  const adjacencyList = new Map<string, string[]>();
  const linkCosts = new Map<string, number>();

  graph.nodes.forEach(node => adjacencyList.set(node.id, []));
  graph.links.forEach(link => {
    const s = String(typeof link.source === 'object' ? (link.source as any).id : link.source);
    const t = String(typeof link.target === 'object' ? (link.target as any).id : link.target);
    const cost = link.cost ?? 1;
    
    // Avoid self-loops and duplicate neighbors
    if (s !== t) {
      const sNeighbors = adjacencyList.get(s);
      const tNeighbors = adjacencyList.get(t);
      
      if (sNeighbors && !sNeighbors.includes(t)) {
          sNeighbors.push(t);
          linkCosts.set(`${s}-${t}`, cost);
      }
      if (tNeighbors && !tNeighbors.includes(s)) {
          tNeighbors.push(s);
          linkCosts.set(`${t}-${s}`, cost);
      }
    }
  });

  const frontier: string[] = [startId];
  const expandedSequence: string[] = [];
  const visited = new Set<string>();
  const parentMap = new Map<string, string | null>();
  const depthMap = new Map<string, number>();
  const costMap = new Map<string, number>();

  parentMap.set(startId, null);
  depthMap.set(startId, 0);
  costMap.set(startId, 0);

  let iteration = 0;

  while (frontier.length > 0) {
    iteration++;
    
    // Choose node based on type
    let currentNodeId: string;
    if (type === 'BFS') {
      currentNodeId = frontier.shift()!;
    } else if (type === 'DFS' || type === 'DLS') {
      currentNodeId = frontier.pop()!;
    } else if (type === 'UCS') {
      // Find node in frontier with lowest cost
      let minIndex = 0;
      let minCost = costMap.get(frontier[0]) ?? Infinity;
      for (let i = 1; i < frontier.length; i++) {
        const cost = costMap.get(frontier[i]) ?? Infinity;
        if (cost < minCost) {
           minCost = cost;
           minIndex = i;
        }
      }
      currentNodeId = frontier.splice(minIndex, 1)[0];
    } else {
      currentNodeId = frontier.shift()!;
    }

    if (visited.has(currentNodeId)) {
        yield {
            iteration,
            expandedNode: null,
            frontier: [...frontier],
            expandedSequence: [...expandedSequence],
            currentNode: currentNodeId,
            path: null,
            found: false,
            depths: Object.fromEntries(depthMap),
            costToReach: Object.fromEntries(costMap)
        };
        continue;
    }

    const currentDepth = depthMap.get(currentNodeId) || 0;
    
    // Depth Limit Check for DLS
    if (type === 'DLS' && currentDepth > limit) {
        // We reached the limit, do not expand this node.
        // It acts as effectively being non-existent or blocked.
        yield {
            iteration,
            expandedNode: null,
            frontier: [...frontier],
            expandedSequence: [...expandedSequence],
            currentNode: currentNodeId,
            path: null,
            found: false,
            depths: Object.fromEntries(depthMap),
            costToReach: Object.fromEntries(costMap)
        };
        continue;
    }

    visited.add(currentNodeId);
    expandedSequence.push(currentNodeId);

    if (currentNodeId === targetId) {
      const path: string[] = [];
      let currState: string | null = targetId;
      while (currState !== null) {
        path.unshift(currState);
        currState = parentMap.get(currState) || null;
      }
      
      yield {
        iteration,
        expandedNode: currentNodeId,
        frontier: [...frontier],
        expandedSequence: [...expandedSequence],
        currentNode: currentNodeId,
        path,
        found: true,
        depths: Object.fromEntries(depthMap),
        costToReach: Object.fromEntries(costMap)
      };
      return;
    }

    const neighbors = (adjacencyList.get(currentNodeId) || []);
    
    // Add neighbors to frontier
    for (const neighbor of neighbors) {
      const edgeCost = linkCosts.get(`${currentNodeId}-${neighbor}`) ?? 1;
      const newCost = (costMap.get(currentNodeId) ?? 0) + edgeCost;

      if (!visited.has(neighbor)) {
        if (!frontier.includes(neighbor)) {
            frontier.push(neighbor); // Pushing to end of array. UCS picks dynamically via lowest cost.
            parentMap.set(neighbor, currentNodeId);
            depthMap.set(neighbor, currentDepth + 1);
            costMap.set(neighbor, newCost);
        } else if (type === 'UCS') {
            // Update cost if a cheaper path is found and node is still in frontier
            const currentNeighborCost = costMap.get(neighbor) ?? Infinity;
            if (newCost < currentNeighborCost) {
                costMap.set(neighbor, newCost);
                parentMap.set(neighbor, currentNodeId);
                depthMap.set(neighbor, currentDepth + 1);
            }
        }
      }
    }

    yield {
      iteration,
      expandedNode: currentNodeId,
      frontier: [...frontier],
      expandedSequence: [...expandedSequence],
      currentNode: currentNodeId,
      path: null,
      found: false,
      depths: Object.fromEntries(depthMap),
      costToReach: Object.fromEntries(costMap)
    };
  }

  yield {
    iteration,
    expandedNode: null,
    frontier: [],
    expandedSequence: [...expandedSequence],
    currentNode: null,
    path: null,
    found: false,
    depths: Object.fromEntries(depthMap),
    costToReach: Object.fromEntries(costMap)
  };
}
