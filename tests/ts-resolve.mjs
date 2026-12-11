// Lets the tests import client modules, which (for the bundler) leave the .ts off their imports.
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); } catch (e) {
    if (spec.startsWith('.') && !/\.[a-z]+$/.test(spec)) return next(`${spec}.ts`, ctx);
    throw e;
  }
}
