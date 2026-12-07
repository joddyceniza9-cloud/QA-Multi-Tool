window.createOfflineOcrWorker = async function createOfflineOcrWorker() {
  if (!window.Tesseract || !window.bookingOcrAssets) {
    throw new Error('Offline OCR assets could not be loaded.');
  }

  const assets = window.bookingOcrAssets;
  const localBase = 'https://booking-ocr.invalid';
  const workerScript = `
    const originalImportScripts = self.importScripts.bind(self);
    const originalFetch = self.fetch.bind(self);
    self.importScripts = (...urls) => {
      for (const url of urls) {
        if (url === '${localBase}/tesseract-core-lstm.wasm.js') {
          (0, eval)(atob(${JSON.stringify(assets.core)}));
        } else if (url === '${localBase}/tesseract-core-simd-lstm.wasm.js') {
          (0, eval)(atob(${JSON.stringify(assets.simdCore)}));
        } else {
          originalImportScripts(url);
        }
      }
    };
    self.fetch = (url, options) => {
      if (url !== '${localBase}/eng.traineddata.gz') return originalFetch(url, options);
      const binary = atob(${JSON.stringify(assets.language)});
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return Promise.resolve(new Response(bytes));
    };
  ` + atob(assets.worker);
  const workerUrl = URL.createObjectURL(new Blob([workerScript], { type: 'text/javascript' }));
  try {
    return await window.Tesseract.createWorker('eng', 1, {
      workerPath: workerUrl,
      workerBlobURL: false,
      corePath: localBase,
      langPath: localBase,
      cacheMethod: 'none'
    });
  } finally {
    URL.revokeObjectURL(workerUrl);
  }
};
