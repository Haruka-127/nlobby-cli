const { transformSync } = require("esbuild");

module.exports = {
  process(source, filename) {
    const { code } = transformSync(source, {
      loader: "ts",
      format: "esm",
      sourcefile: filename,
      sourcemap: "inline",
    });
    return { code };
  },
};
