const express = require('express');
const { Pool } = require('pg');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS vendedores (
      id TEXT PRIMARY KEY,
      nome TEXT NOT NULL,
      pct NUMERIC NOT NULL
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS lancamentos (
      id TEXT PRIMARY KEY,
      data DATE,
      vendedor_id TEXT,
      venda NUMERIC DEFAULT 0,
      pct NUMERIC DEFAULT 0,
      comissao NUMERIC DEFAULT 0,
      obs TEXT,
      criado_em TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  console.log('✅ Banco conectado e tabelas verificadas');
}

// ── VENDEDORES ────────────────────────────────────────────────────────────────
app.get('/api/vendedores', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM vendedores ORDER BY nome');
    res.json(r.rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/vendedores', async (req, res) => {
  try {
    const { id, nome, pct } = req.body;
    const r = await pool.query(
      'INSERT INTO vendedores (id, nome, pct) VALUES ($1, $2, $3) RETURNING *',
      [id, nome, pct]
    );
    res.json(r.rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/vendedores/:id', async (req, res) => {
  try {
    const { nome, pct } = req.body;
    await pool.query('UPDATE vendedores SET nome=$1, pct=$2 WHERE id=$3', [nome, pct, req.params.id]);
    await pool.query(
      'UPDATE lancamentos SET pct=$1, comissao=ROUND(venda*$1/100,2) WHERE vendedor_id=$2',
      [pct, req.params.id]
    );
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/vendedores/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM vendedores WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── LANÇAMENTOS ───────────────────────────────────────────────────────────────
app.get('/api/lancamentos', async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT id, data::text, vendedor_id,
             venda::float, pct::float, comissao::float, obs, criado_em
      FROM lancamentos ORDER BY criado_em DESC
    `);
    res.json(r.rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/lancamentos', async (req, res) => {
  try {
    const { id, data, vendedor_id, venda, pct, comissao, obs } = req.body;
    const r = await pool.query(
      `INSERT INTO lancamentos (id, data, vendedor_id, venda, pct, comissao, obs)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [id, data, vendedor_id, venda, pct, comissao, obs || null]
    );
    res.json(r.rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/lancamentos/:id', async (req, res) => {
  try {
    const { data, vendedor_id, venda, pct, comissao, obs } = req.body;
    await pool.query(
      `UPDATE lancamentos SET data=$1,vendedor_id=$2,venda=$3,pct=$4,comissao=$5,obs=$6 WHERE id=$7`,
      [data, vendedor_id, venda, pct, comissao, obs || null, req.params.id]
    );
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/lancamentos/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM lancamentos WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'comissoes.html'));
});

init().then(() => {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`🚀 Sistema rodando na porta ${PORT}`);
  });
}).catch(e => {
  console.error('❌ Erro ao conectar ao banco:', e.message);
  process.exit(1);
});
