/**
 * Prettier Configuration for Apify Lead Enricher Actor
 * Consistent code formatting across the entire project
 */

module.exports = {
  // Formatting options
  singleQuote: true,
  trailingComma: 'es5',
  tabWidth: 2,
  semi: true,
  printWidth: 100,
  endOfLine: 'lf',
  
  // TypeScript specific
  parser: 'typescript',
  
  // JSDoc formatting
  jsdocParser: true,
  jsdocSeparateReturnsFromParam: true,
  jsdocSeparateTagGroups: true,
  
  // Override for specific file types
  overrides: [
    {
      files: '*.json',
      options: {
        printWidth: 120,
        tabWidth: 2
      }
    },
    {
      files: ['*.yml', '*.yaml'],
      options: {
        tabWidth: 2,
        singleQuote: false
      }
    },
    {
      files: '*.md',
      options: {
        printWidth: 80,
        proseWrap: 'always'
      }
    }
  ]
};