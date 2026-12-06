(function (global) {
  const optionsModule = global.YTSMA
    && global.YTSMA.ui
    && global.YTSMA.ui.options;

  if (!optionsModule || typeof optionsModule.init !== "function") {
    console.error("YTSMA: Options module failed to load.");
    return;
  }

  const run = () => {
    optionsModule.init().catch((err) => {
      console.error("YTSMA: Options initialization failure", err);
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run, { once: true });
  } else {
    run();
  }
})(window);
