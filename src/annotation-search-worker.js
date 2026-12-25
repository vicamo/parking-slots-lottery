import { searchRegions } from './annotation-search.js';
self.onmessage = ({ data }) => {
  try {
    const boxes = searchRegions(
      new Uint8Array(data.mask),
      data.width,
      data.height,
      data.templates,
      (p) => self.postMessage({ progress: p }),
    );
    self.postMessage({ boxes });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
