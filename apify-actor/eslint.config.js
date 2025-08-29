module.exports = [
  {
    files: ["src/**/*.js"],
    languageOptions: {
      ecmaVersion: 2020,
      sourceType: "module",
      globals: {
        console: "readonly",
        process: "readonly",
        Buffer: "readonly",
        __dirname: "readonly",
        __filename: "readonly",
        exports: "writable",
        module: "writable",
        require: "readonly"
      }
    },
    rules: {
      "no-unused-vars": ["error", { "argsIgnorePattern": "^_" }],
      "no-console": "warn",
      "no-debugger": "error",
      "prefer-const": "error",
      "no-var": "error",
      "eqeqeq": "error",
      "curly": "error",
      "require-await": "error",
      "no-duplicate-imports": "error"
    }
  },
  {
    files: ["**/*.config.js", "jest.config.js"],
    languageOptions: {
      globals: {
        module: "writable",
        process: "readonly"
      }
    },
    rules: {
      "no-console": "off"
    }
  },
  // Ignore TypeScript files for now since they need proper parser
  {
    ignores: ["src/**/*.ts", "test/**/*.ts", "dist/**", "node_modules/**"]
  }
];