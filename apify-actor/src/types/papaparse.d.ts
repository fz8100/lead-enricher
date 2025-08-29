/**
 * Type declarations for papaparse
 * Since @types/papaparse may not be available or properly configured
 */

declare module 'papaparse' {
  interface ParseConfig {
    delimiter?: string;
    newline?: string;
    quoteChar?: string;
    escapeChar?: string;
    header?: boolean;
    transformHeader?: (header: string, index: number) => string;
    dynamicTyping?:
      | boolean
      | { [column: string]: boolean }
      | ((column: string | number) => boolean);
    preview?: number;
    encoding?: string;
    worker?: boolean;
    comments?: boolean | string;
    step?: (results: ParseResult<any>, parser: Parser) => void;
    complete?: (results: ParseResult<any>, file?: File) => void;
    error?: (error: ParseError, file?: File) => void;
    download?: boolean;
    downloadRequestHeaders?: { [header: string]: string };
    downloadRequestBody?: any;
    skipEmptyLines?: boolean | 'greedy';
    chunk?: (results: ParseResult<any>, parser: Parser) => void;
    fastMode?: boolean;
    beforeFirstChunk?: (chunk: string) => string | void;
    withCredentials?: boolean;
    transform?: (value: string, column: string | number) => any;
    delimitersToGuess?: string[];
  }

  interface UnparseConfig {
    quotes?: boolean | boolean[] | ((value: any, column: number) => boolean);
    quoteChar?: string;
    escapeChar?: string;
    delimiter?: string;
    header?: boolean;
    newline?: string;
    skipEmptyLines?: boolean | 'greedy';
    columns?: string[];
  }

  interface ParseError {
    type: string;
    code: string;
    message: string;
    row: number;
  }

  interface ParseMeta {
    delimiter: string;
    linebreak: string;
    aborted: boolean;
    truncated: boolean;
    cursor: number;
    fields?: string[];
  }

  interface ParseResult<T> {
    data: T[];
    errors: ParseError[];
    meta: ParseMeta;
  }

  interface Parser {
    parse(input: string | File, config?: ParseConfig): ParseResult<any>;
    abort(): void;
    resume(): void;
    pause(): void;
  }

  function parse<T = any>(
    input: string | File,
    config?: ParseConfig
  ): ParseResult<T>;
  function unparse<T = any>(data: T[] | T[][], config?: UnparseConfig): string;

  const Papa: {
    parse: typeof parse;
    unparse: typeof unparse;
    LocalChunkSize: number;
    RemoteChunkSize: number;
    DefaultDelimiter: string;
    BAD_DELIMITERS: string[];
  };

  export = Papa;
}
