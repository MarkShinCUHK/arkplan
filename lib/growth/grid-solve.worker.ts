import { solveGrid, type SolverInput } from "./grid-solve";

self.onmessage = (event:MessageEvent<SolverInput>) => self.postMessage(solveGrid(event.data));
