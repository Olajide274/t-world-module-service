import { useEffect, useState, useCallback } from 'react';
import { api } from './api.js';

const btn = 'px-3 py-1.5 rounded bg-indigo-600 text-white text-sm hover:bg-indigo-700 disabled:opacity-50';
const field = 'border rounded px-2 py-1.5 text-sm w-full';
const fmt = (d) => new Date(d).toLocaleString();

const Card = ({ title, children }) => (
  <section className="bg-white rounded-lg shadow p-4 mb-4">
    {title && <h2 className="font-semibold mb-3">{title}</h2>}
    {children}
  </section>
);
const Err = ({ msg }) => (msg ? <p className="text-red-600 text-sm my-2">{msg}</p> : null);
const Ok = ({ msg }) => (msg ? <p className="text-green-700 text-sm my-2">{msg}</p> : null);

function Table({ head, rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead>
          <tr className="border-b text-gray-500">
            {head.map((h) => <th key={h} className="py-1 pr-4">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b last:border-0">
              {r.map((c, j) => <td key={j} className="py-1 pr-4 align-top">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="text-gray-400 text-sm py-2">Nothing yet.</p>}
    </div>
  );
}

function Login({ onLogin }) {
  const [email, setEmail] = useState('admin@tworld.test');
  const [password, setPassword] = useState('Admin123!');
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault();
    setErr('');
    try {
      const d = await api('/auth/login', { method: 'POST', body: { email, password } });
      localStorage.setItem('token', d.token);
      onLogin(d.user);
    } catch (x) {
      setErr(x.message);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <form onSubmit={submit} className="bg-white p-6 rounded-lg shadow w-80 space-y-3">
        <h1 className="text-lg font-bold">T-World Admin</h1>
        <input className={field} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
        <input className={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
        <Err msg={err} />
        <button className={btn + ' w-full'}>Log in</button>
        <p className="text-xs text-gray-400">Demo: admin / alice / bob @tworld.test</p>
      </form>
    </div>
  );
}

function ContentTab({ refresh }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ title: '', body: '', tags: '' });
  const [opts, setOpts] = useState({ tone: 'neutral', length: 'medium' });
  const [results, setResults] = useState({});
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const p = new URLSearchParams({ page });
      if (q) p.set('q', q);
      if (tag) p.set('tag', tag);
      const d = await api('/content?' + p);
      setItems(d.items);
      setTotal(d.total);
    } catch (e) {
      setErr(e.message);
    }
  }, [q, tag, page]);
  useEffect(() => { load(); }, [load]);

  async function create(e) {
    e.preventDefault();
    setErr('');
    try {
      await api('/content', {
        method: 'POST',
        body: {
          title: form.title,
          body: form.body,
          tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
        },
      });
      setForm({ title: '', body: '', tags: '' });
      setPage(1);
      load();
    } catch (x) {
      setErr(x.message);
    }
  }

  async function summarize(id) {
    setErr('');
    try {
      const d = await api(`/content/${id}/ai/summarize`, { method: 'POST', body: opts });
      setResults((r) => ({ ...r, [id]: d }));
      refresh();
    } catch (x) {
      setErr(x.message);
    }
  }

  return (
    <>
      <Card title="New content">
        <form onSubmit={create} className="space-y-2">
          <input className={field} placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea className={field} rows={3} placeholder="Body" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          <input className={field} placeholder="Tags (comma separated)" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
          <button className={btn}>Create</button>
        </form>
      </Card>

      <Card title={`Content (${total})`}>
        <div className="flex gap-2 mb-3 flex-wrap">
          <input className={field + ' max-w-xs'} placeholder="Search text" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <input className={field + ' max-w-xs'} placeholder="Filter by tag" value={tag} onChange={(e) => { setTag(e.target.value); setPage(1); }} />
          <select className="border rounded px-2 text-sm" value={opts.tone} onChange={(e) => setOpts({ ...opts, tone: e.target.value })}>
            {['neutral', 'formal', 'casual', 'friendly'].map((t) => <option key={t}>{t}</option>)}
          </select>
          <select className="border rounded px-2 text-sm" value={opts.length} onChange={(e) => setOpts({ ...opts, length: e.target.value })}>
            {['short', 'medium', 'long'].map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <Err msg={err} />
        {items.map((it) => {
          const r = results[it._id];
          return (
            <div key={it._id} className="border-b last:border-0 py-3">
              <div className="flex justify-between gap-2">
                <div>
                  <p className="font-medium">{it.title}</p>
                  <p className="text-sm text-gray-600 line-clamp-2">{it.body}</p>
                  <p className="text-xs text-gray-400">{it.tags.join(', ')} · {fmt(it.createdAt)}</p>
                </div>
                <button className={btn + ' h-8 shrink-0'} onClick={() => summarize(it._id)}>Summarize</button>
              </div>
              {r && (
                <div className={`mt-2 p-2 rounded text-sm ${r.status === 'SUCCESS' ? 'bg-green-50' : 'bg-yellow-50'}`}>
                  <p><b>{r.status}</b> · {r.latencyMs}ms · +{r.tokensAwarded} tokens · balance {r.totalTokenBalance}</p>
                  <p className="mt-1">{r.output}</p>
                  {r.note && <p className="text-yellow-700 mt-1">{r.note}</p>}
                  {r.fallback && <p className="text-yellow-700 mt-1">Fallback used: {r.error}</p>}
                </div>
              )}
            </div>
          );
        })}
        <div className="flex gap-2 mt-3">
          <button className={btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
          <span className="text-sm py-1.5">Page {page}</span>
          <button className={btn} disabled={page * 10 >= total} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </Card>
    </>
  );
}

function RunsTab() {
  const [items, setItems] = useState([]);
  const [err, setErr] = useState('');
  useEffect(() => { api('/ai/runs').then((d) => setItems(d.items)).catch((e) => setErr(e.message)); }, []);
  return (
    <Card title="AI runs">
      <Err msg={err} />
      <Table
        head={['When', 'Content', 'Status', 'Latency', 'Tokens', 'Output']}
        rows={items.map((r) => [fmt(r.createdAt), r.contentId?.title ?? '-', r.status, `${r.latencyMs}ms`, r.tokensAwarded, r.output])}
      />
    </Card>
  );
}

function TokensTab({ refresh }) {
  const [hist, setHist] = useState([]);
  const [conv, setConv] = useState([]);
  const [form, setForm] = useState({ toAsset: 'MOCK_USDT', amount: 100 });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const [h, c] = await Promise.all([api('/tokens/history'), api('/tokens/conversions')]);
      setHist(h.items);
      setConv(c.items);
    } catch (e) {
      setErr(e.message);
    }
    refresh();
  }, [refresh]);
  useEffect(() => { load(); }, [load]);

  async function convert(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const d = await api('/tokens/convert', { method: 'POST', body: { toAsset: form.toAsset, amount: Number(form.amount) } });
      setMsg(`Converted to ${d.convertedAmount} · tx ${d.txHashMock.slice(0, 18)}…`);
      load();
    } catch (x) {
      setErr(x.message);
    }
  }

  async function withdraw(id) {
    setErr(''); setMsg('');
    try {
      const d = await api('/tokens/withdraw', { method: 'POST', body: id ? { conversionId: id } : {} });
      setMsg(`Withdrawal ${d.status} on ${d.network} · tx ${d.txHashMock.slice(0, 18)}… · ${d.withdrawn.join(', ')}`);
      load();
    } catch (x) {
      setErr(x.message);
    }
  }

  return (
    <>
      <Card title="Convert tokens (100 tokens = 1 MOCK_USDT, 200 tokens = 0.01 MOCK_ETH)">
        <form onSubmit={convert} className="flex gap-2 flex-wrap">
          <select className="border rounded px-2 text-sm" value={form.toAsset} onChange={(e) => setForm({ ...form, toAsset: e.target.value })}>
            <option>MOCK_USDT</option>
            <option>MOCK_ETH</option>
          </select>
          <input className={field + ' max-w-[8rem]'} type="number" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <button className={btn}>Convert</button>
          <button type="button" className={btn} onClick={() => withdraw()}>Withdraw all</button>
        </form>
        <Err msg={err} />
        <Ok msg={msg} />
      </Card>

      <Card title="Conversions">
        <Table
          head={['When', 'Tokens', 'Received', 'Status', 'Tx', '']}
          rows={conv.map((c) => [
            fmt(c.createdAt), c.amount, `${c.convertedAmount} ${c.toAsset}`, c.status, c.txHashMock.slice(0, 14) + '…',
            c.status === 'CONVERTED' ? <button className={btn} onClick={() => withdraw(c._id)}>Withdraw</button> : '',
          ])}
        />
      </Card>

      <Card title="Token history (ledger)">
        <Table
          head={['When', 'Type', 'Source', 'Amount', 'Balance after']}
          rows={hist.map((t) => [fmt(t.createdAt), t.type, t.source, t.amount > 0 ? `+${t.amount}` : t.amount, t.balanceAfter])}
        />
      </Card>
    </>
  );
}

function AdminTab() {
  const [users, setUsers] = useState([]);
  const [hist, setHist] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/admin/users').then((d) => setUsers(d.items)).catch((e) => setErr(e.message)); }, []);

  async function show(u) {
    try {
      const d = await api(`/admin/users/${u._id}/history`);
      setHist({ user: u, items: d.items });
    } catch (x) {
      setErr(x.message);
    }
  }

  return (
    <>
      <Card title="User token balances">
        <Err msg={err} />
        <Table
          head={['Name', 'Email', 'Role', 'Balance', '']}
          rows={users.map((u) => [u.name, u.email, u.role, u.tokenBalance, <button className={btn} onClick={() => show(u)}>History</button>])}
        />
      </Card>
      {hist && (
        <Card title={`History: ${hist.user.email}`}>
          <Table
            head={['When', 'Type', 'Source', 'Amount', 'Balance after']}
            rows={hist.items.map((t) => [fmt(t.createdAt), t.type, t.source, t.amount > 0 ? `+${t.amount}` : t.amount, t.balanceAfter])}
          />
        </Card>
      )}
    </>
  );
}

function Dashboard({ user, onLogout }) {
  const [tab, setTab] = useState('content');
  const [balance, setBalance] = useState(null);
  const refresh = useCallback(() => {
    api('/tokens/balance').then((d) => setBalance(d.tokenBalance)).catch(() => {});
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const tabs = ['content', 'runs', 'tokens', ...(user.role === 'admin' ? ['admin'] : [])];

  return (
    <div className="max-w-4xl mx-auto p-4">
      <header className="flex justify-between items-center mb-4">
        <div>
          <h1 className="text-xl font-bold">T-World Admin</h1>
          <p className="text-sm text-gray-500">{user.email} ({user.role}) · balance <b>{balance ?? '…'}</b> tokens</p>
        </div>
        <button className={btn} onClick={onLogout}>Log out</button>
      </header>
      <nav className="flex gap-2 mb-4">
        {tabs.map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded text-sm capitalize ${tab === t ? 'bg-indigo-600 text-white' : 'bg-white shadow'}`}>
            {t}
          </button>
        ))}
      </nav>
      {tab === 'content' && <ContentTab refresh={refresh} />}
      {tab === 'runs' && <RunsTab />}
      {tab === 'tokens' && <TokensTab refresh={refresh} />}
      {tab === 'admin' && <AdminTab />}
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem('token')) { setReady(true); return; }
    api('/auth/me')
      .then(setUser)
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setReady(true));
  }, []);

  if (!ready) return null;
  if (!user) return <Login onLogin={setUser} />;
  return <Dashboard user={user} onLogout={() => { localStorage.removeItem('token'); setUser(null); }} />;
}
