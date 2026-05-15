import fs from 'fs/promises';
import path from 'path';

const VIA_CEP_URL = cep => `https://viacep.com.br/ws/${cep}/json/`;

function normalizeCep(raw) {
  if (!raw) return null;
  // remove non-digits and keep only 8 digits
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length !== 8) return null;
  return digits;
}

async function readRowsFromCsv(filePath) {
  const content = await fs.readFile(filePath, 'utf8');
  const lines = content.split(/\r?\n/);

  const headerIndex = lines.findIndex(line => line && line.trim());
  if (headerIndex === -1) {
    throw new Error('CSV vazio');
  }

  const headers = lines[headerIndex]
    .split(',')
    .map(h => h.trim().replace(/"/g, ''))
    .map(h => h.toUpperCase());

  const IDIndex = headers.indexOf('ID');
  const cepIndex = headers.indexOf('CEP');
  if (IDIndex === -1 || cepIndex === -1) {
    throw new Error('CSV cabeçalho deve incluir ID e CEP');
  }

  const rows = [];
  const invalidRows = [];
  const seen = new Set();

  for (let i = headerIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !line.trim()) continue;

    const cols = line.split(',');
    const rawID = (cols[IDIndex] || '').trim().replace(/"/g, '');
    const rawCep = (cols[cepIndex] || '').trim().replace(/"/g, '');
    const cep = normalizeCep(rawCep);

    if (!rawID || !cep) {
      invalidRows.push({ line: i + 1, ID: rawID, cep: rawCep });
      continue;
    }

    const key = `${rawID}|${cep}`;
    if (!seen.has(key)) {
      rows.push({ ID: rawID, cep });
      seen.add(key);
    }
  }

  return { rows, invalidRows };
}

async function fetchIbgeForCep(cep) {
  try {
    const res = await fetch(VIA_CEP_URL(cep));
    if (!res.ok) return null;
    const data = await res.json();
    if (data.erro) return null;
    // ViaCEP returns 'ibge' field
    return data.ibge || null;
  } catch (err) {
    return null;
  }
}

function formatSqlValue(value) {
  if (/^\d+$/.test(value)) return value;
  return `'${value.replace(/'/g, "''")}'`;
}

function generateUpdateStatement(row, ibge) {
  if (!ibge) return `-- SEM CODIGO PARA ${row.cep} (ID ${row.ID})`;
  return `UPDATE TABLE SET CDIBGE = ${ibge} WHERE ID = ${formatSqlValue(row.ID)};`;
}

async function main() {
  const args = process.argv.slice(2);
  const input = args[0] || 'ceps.csv';
  const out = args[1] || 'updates.sql';

  const inputPath = path.resolve(process.cwd(), input);
  const outPath = path.resolve(process.cwd(), out);

  console.log('Lendo aquivo csv', inputPath);
  const { rows, invalidRows } = await readRowsFromCsv(inputPath);
  console.log(`Encontradas ${rows.length} linha(s) única(s)`);
  if (invalidRows.length > 0) {
    console.log(`Ignoradas ${invalidRows.length} linha(s) inválida(s)`);
  }

  const lines = [];
  const ibgeByCep = new Map();

  for (const row of rows) {
    process.stdout.write(`buscando ${row.cep} (ID ${row.ID}) ... `);
    let ibge = null;
    if (ibgeByCep.has(row.cep)) {
      ibge = ibgeByCep.get(row.cep);
    } else {
      ibge = await fetchIbgeForCep(row.cep);
      ibgeByCep.set(row.cep, ibge);
    }
    if (ibge) {
      console.log(ibge);
      lines.push(generateUpdateStatement(row, ibge));
    } else {
      console.log('SEM DADOS');
      lines.push(generateUpdateStatement(row, ibge));
    }
  }

  await fs.writeFile(outPath, lines.join('\n') + '\n', 'utf8');
  console.log('Arquivo escrito', outPath);
}

if (process.env.NODE_ENV !== 'test') {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
