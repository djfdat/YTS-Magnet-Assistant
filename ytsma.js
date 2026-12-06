(function (global) {
  // Thin bootstrap: keep runtime wiring separate from feature logic so
  // content-script startup stays predictable and easy to debug.
  const injector = global.YTSMA
    && global.YTSMA.ui
    && global.YTSMA.ui.injector;

  if (!injector || typeof injector.init !== "function") {
    console.error("YTSMA: UI injector module failed to load.");
    return;
  }

  injector.init().catch((err) => {
    console.error("YTSMA: Critical Initialization Failure", err);
  });
})(window);
