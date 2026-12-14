/** As much of a Debug Adapter Protocol client as the debugger's test needs. */
import { connect, type Socket } from 'node:net';

export interface DapMessage {
  type: 'response' | 'event';
  request_seq?: number;
  success?: boolean;
  message?: string;
  event?: string;
  body?: Record<string, unknown>;
}

export class Dap {
  private seq = 0;
  private buffer = Buffer.alloc(0);
  private readonly received: DapMessage[] = [];
  private waiting: (() => void) | undefined;

  private constructor(private readonly socket: Socket) {
    socket.on('data', (chunk) => this.read(chunk));
  }

  static open(port: number): Promise<Dap> {
    return new Promise((resolve, reject) => {
      const socket = connect(port, '127.0.0.1', () => resolve(new Dap(socket)));
      socket.once('error', reject);
    });
  }

  async request(command: string, args: object = {}): Promise<DapMessage> {
    const seq = ++this.seq;
    const text = JSON.stringify({ seq, type: 'request', command, arguments: args });
    this.socket.write(`Content-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`);
    const answer = await this.next((m) => m.type === 'response' && m.request_seq === seq);
    if (!answer.success) {
      throw new Error(`${command}: ${answer.message} ${JSON.stringify(answer.body)}`);
    }
    return answer;
  }

  /** The first message not yet taken that matches. */
  async next(wanted: (message: DapMessage) => boolean): Promise<DapMessage> {
    const deadline = Date.now() + 60_000;
    for (;;) {
      const at = this.received.findIndex(wanted);
      if (at >= 0) {
        return this.received.splice(at, 1)[0];
      }
      if (Date.now() > deadline) {
        throw new Error('The debugger did not answer');
      }
      await new Promise<void>((resolve) => {
        this.waiting = resolve;
        setTimeout(resolve, 1000);
      });
    }
  }

  close(): void {
    this.socket.destroy();
  }

  private read(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      const start = this.buffer.indexOf('\r\n\r\n');
      if (start < 0) {
        return;
      }
      const length = Number(
        /Content-Length: (\d+)/.exec(this.buffer.toString('utf8', 0, start))![1],
      );
      const end = start + 4 + length;
      if (this.buffer.length < end) {
        return;
      }
      this.received.push(JSON.parse(this.buffer.toString('utf8', start + 4, end)) as DapMessage);
      this.buffer = this.buffer.subarray(end);
      this.waiting?.();
    }
  }
}
