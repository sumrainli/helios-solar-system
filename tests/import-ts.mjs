// Node 22.18+ 直接加载项目中的 TypeScript，补齐 Vite 允许省略的扩展名。
import { registerHooks } from 'node:module';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL?.endsWith('.ts') && !specifier.endsWith('.ts') && !specifier.endsWith('.json')) {
      return next(specifier + '.ts', context);
    }
    return next(specifier, context);
  },
});
