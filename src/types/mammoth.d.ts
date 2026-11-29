declare module 'mammoth' {
  export interface MammothInput {
    buffer?: Buffer;
    arrayBuffer?: ArrayBuffer;
    path?: string;
  }

  export interface MammothOptions {
    styleMap?: string | string[];
  }

  export interface MammothResult {
    value: string;
    messages: Array<{ type: string; message: string }>;
  }

  export function convertToHtml(
    input: MammothInput,
    options?: MammothOptions
  ): Promise<MammothResult>;

  export function extractRawText(input: MammothInput): Promise<MammothResult>;
}
