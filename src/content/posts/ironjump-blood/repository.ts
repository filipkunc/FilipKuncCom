import upstream from '../../../../games/ironjump/upstream.json';

const repo = 'https://github.com/filipkunc/IronJump';
const { revision } = upstream;
export const port = `${repo}/tree/${revision}/Blood`;

export function bloodFile(path: string, start?: number, end?: number): string {
  const lines = start ? `#L${start}${end ? '-L' + end : ''}` : '';
  return `${repo}/blob/${revision}/Blood/${path}${lines}`;
}
