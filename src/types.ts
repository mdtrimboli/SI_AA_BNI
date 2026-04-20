export interface Node {
  id: string;
  name: string;
}

export interface Link {
  source: string;
  target: string;
  cost?: number;
}

export interface GraphData {
  nodes: Node[];
  links: Link[];
}

export type AlgorithmType = 'BFS' | 'DFS' | 'DLS' | 'UCS';

export interface SearchStep {
  iteration: number;
  expandedNode: string | null;
  frontier: string[];
  expandedSequence: string[];
  currentNode: string | null;
  path: string[] | null;
  found: boolean;
  depths?: Record<string, number>;
  costToReach?: Record<string, number>;
}
