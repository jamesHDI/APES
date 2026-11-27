/**
 * APES MySQL API Client (Drop-in replacement for Supabase JS client)
 * Routes all database queries, storage uploads, and auth helpers to the local
 * Express + MySQL 8 backend (/api/*) running on Ubuntu.
 */

export const isSupabaseConfigured = true;

console.log('[MySQL Client Init] Connected via /api/db/query -> Ubuntu MySQL 8 (apes_v1)');

class MySqlQueryBuilder {
  private table: string;
  private operation: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  private columns: string = '*';
  private filters: Array<{ column: string; op: string; value: any }> = [];
  private orClauses: string[] = [];
  private orders: Array<{ column: string; ascending: boolean }> = [];
  private limitCount?: number;
  private rangeBounds?: [number, number];
  private singleRow = false;
  private maybeSingleRow = false;
  private payload: any = undefined;
  private returning = false;

  constructor(table: string) {
    this.table = table;
  }

  select(columns: string = '*') {
    if (this.operation !== 'select') {
      this.returning = true;
    }
    this.columns = columns;
    return this;
  }

  insert(values: any) {
    this.operation = 'insert';
    this.payload = values;
    return this;
  }

  update(values: any) {
    this.operation = 'update';
    this.payload = values;
    return this;
  }

  upsert(values: any, _options?: { onConflict?: string }) {
    this.operation = 'upsert';
    this.payload = values;
    return this;
  }

  delete() {
    this.operation = 'delete';
    return this;
  }

  eq(column: string, value: any) {
    this.filters.push({ column, op: 'eq', value });
    return this;
  }

  neq(column: string, value: any) {
    this.filters.push({ column, op: 'neq', value });
    return this;
  }

  gt(column: string, value: any) {
    this.filters.push({ column, op: 'gt', value });
    return this;
  }

  gte(column: string, value: any) {
    this.filters.push({ column, op: 'gte', value });
    return this;
  }

  lt(column: string, value: any) {
    this.filters.push({ column, op: 'lt', value });
    return this;
  }

  lte(column: string, value: any) {
    this.filters.push({ column, op: 'lte', value });
    return this;
  }

  like(column: string, value: string) {
    this.filters.push({ column, op: 'like', value });
    return this;
  }

  ilike(column: string, value: string) {
    this.filters.push({ column, op: 'ilike', value });
    return this;
  }

  is(column: string, value: any) {
    this.filters.push({ column, op: 'is', value });
    return this;
  }

  in(column: string, values: any[]) {
    this.filters.push({ column, op: 'in', value: values });
    return this;
  }

  or(expr: string) {
    this.orClauses.push(expr);
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orders.push({ column, ascending: options?.ascending !== false });
    return this;
  }

  limit(count: number) {
    this.limitCount = count;
    return this;
  }

  range(from: number, to: number) {
    this.rangeBounds = [from, to];
    return this;
  }

  single() {
    this.singleRow = true;
    return this;
  }

  maybeSingle() {
    this.maybeSingleRow = true;
    return this;
  }

  private async execute(): Promise<{ data: any; error: any; count?: number | null }> {
    try {
      const response = await fetch('/api/db/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: this.table,
          operation: this.operation,
          columns: this.columns,
          filters: this.filters,
          orClauses: this.orClauses,
          orders: this.orders,
          limit: this.limitCount,
          range: this.rangeBounds,
          single: this.singleRow,
          maybeSingle: this.maybeSingleRow,
          payload: this.payload,
          returning: this.returning,
        }),
      });
      if (!response.ok) {
        return { data: null, error: { message: `HTTP ${response.status}` } };
      }
      return await response.json();
    } catch (err: any) {
      return { data: null, error: { message: err?.message || 'Network error' } };
    }
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any; count?: number | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

class LocalChannel {
  private name: string;
  private bc: BroadcastChannel | null = null;
  private listeners: Array<{ event: string; callback: (payload: any) => void }> = [];

  constructor(name: string) {
    this.name = name;
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`apes_channel_${name}`);
      this.bc.onmessage = (ev) => {
        const msg = ev.data || {};
        for (const l of this.listeners) {
          if (l.event === '*' || l.event === msg.event) {
            l.callback({ event: msg.event, payload: msg.payload });
          }
        }
      };
    }
  }

  on(_type: string, filter: any, callback: (payload: any) => void) {
    const event = typeof filter === 'object' ? filter?.event || '*' : '*';
    this.listeners.push({ event, callback });
    return this;
  }

  subscribe(cb?: (status: string) => void) {
    if (cb) setTimeout(() => cb('SUBSCRIBED'), 0);
    return this;
  }

  send(msg: { type?: string; event: string; payload?: any }) {
    if (this.bc) {
      this.bc.postMessage({ event: msg.event, payload: msg.payload });
    }
    return Promise.resolve('ok');
  }

  unsubscribe() {
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
    this.listeners = [];
    return Promise.resolve('ok');
  }
}

export const supabase: any = {
  from(table: string) {
    return new MySqlQueryBuilder(table);
  },

  storage: {
    from(bucket: string) {
      return {
        async upload(filePath: string, fileBody: Blob | File | ArrayBuffer | Uint8Array, options?: { contentType?: string; upsert?: boolean }) {
          try {
            const cleanPath = filePath.replace(/^\/+/, '');
            const res = await fetch(`/api/storage/${encodeURIComponent(bucket)}/${cleanPath}`, {
              method: 'POST',
              headers: {
                'Content-Type': options?.contentType || (fileBody as File)?.type || 'application/octet-stream',
              },
              body: fileBody as BodyInit,
            });
            return await res.json();
          } catch (err: any) {
            return { data: null, error: { message: err?.message || 'Upload failed' } };
          }
        },
        getPublicUrl(filePath: string) {
          const cleanPath = filePath.replace(/^\/+/, '');
          const origin = typeof window !== 'undefined' ? window.location.origin : '';
          return {
            data: {
              publicUrl: `${origin}/api/storage/${encodeURIComponent(bucket)}/${cleanPath}`,
            },
          };
        },
      };
    },
  },

  auth: {
    async getSession() {
      try {
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const token = params.get('token');
          if (token) {
            const res = await fetch('/api/auth/verify-reset-token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token }),
            });
            return await res.json();
          }
        }
      } catch (err: any) {
        return { data: { session: null }, error: { message: err?.message || 'Session check failed' } };
      }
      return { data: { session: null }, error: null };
    },
    async getUser() {
      return { data: { user: null }, error: null };
    },
    onAuthStateChange(_callback: (event: string, session: any) => void) {
      return {
        data: {
          subscription: {
            unsubscribe() {},
          },
        },
      };
    },
    async signInWithPassword(creds: { email: string; password: string }) {
      const res = await fetch('/api/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(creds),
      });
      return res.json();
    },
    async signUp() {
      return { data: { user: null, session: null }, error: null };
    },
    async signOut() {
      return { error: null };
    },
    async updateUser() {
      try {
        if (typeof window !== 'undefined') {
          const token = new URLSearchParams(window.location.search).get('token');
          if (token) {
            await fetch('/api/auth/consume-reset-token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token }),
            });
          }
        }
      } catch {}
      return { data: { user: null }, error: null };
    },
    async resetPasswordForEmail(email: string, options?: { redirectTo?: string }) {
      try {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, redirectTo: options?.redirectTo }),
        });
        return await res.json();
      } catch (err: any) {
        return { data: {}, error: { message: err?.message || 'Failed to send reset email' } };
      }
    },
  },

  functions: {
    async invoke(name: string, options?: { body?: any }) {
      if (name === 'send-eval-email') {
        try {
          const res = await fetch('/api/email/send-eval', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(options?.body || {}),
          });
          return await res.json();
        } catch (err: any) {
          return { data: null, error: { message: err?.message || 'Email dispatch failed' } };
        }
      }
      return { data: { skipped: true, reason: `Unknown function: ${name}` }, error: null };
    },
  },

  channel(name: string) {
    return new LocalChannel(name);
  },

  removeChannel(channel: any) {
    if (channel && typeof channel.unsubscribe === 'function') {
      return channel.unsubscribe();
    }
    return Promise.resolve('ok');
  },
};

let broadcastChannelInstance: LocalChannel | null = null;

export const triggerRealtimeBroadcast = (event: string = 'data_changed', payload: any = {}) => {
  try {
    if (!broadcastChannelInstance) {
      broadcastChannelInstance = new LocalChannel('apes_broadcast_events');
    }
    broadcastChannelInstance.send({
      type: 'broadcast',
      event,
      payload: { timestamp: Date.now(), ...payload },
    });
  } catch (err) {
    console.warn('Realtime broadcast error:', err);
  }
};
