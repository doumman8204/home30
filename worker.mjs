const html = /* PAGE */ '';
const fields = { name: 60, phone: 30, email: 160, region: 100, apartment: 120, date: 10, program: 20, question: 2000 };
const programs = ['study', 'malaysia', 'country', 'undecided'];
const options = ['golf', 'leisure', 'undecided'];
const programLabels = {
  study: '말레이시아 방학 어학연수',
  malaysia: '말레이시아 한 달 살기',
  country: '근교 전원주택 한 달 체험',
  undecided: '상담 후 결정'
};
const stayLabels = { golf: '골프 중심', leisure: '여행·휴양 중심', undecided: '상담 후 결정' };

async function saveToSheet(env, record) {
  const endpoint = new URL(env.HANDAL_SHEETS_URL);
  if (endpoint.origin !== 'https://script.google.com' ||
      !/^\/macros\/s\/[\w-]+\/exec$/.test(endpoint.pathname) || endpoint.search || endpoint.hash) {
    throw new Error('Invalid Sheets endpoint');
  }
  const date = new Date(record.submitted_at);
  const koreanTime = new Date(+date + 9 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
  const row = [
    record.id, koreanTime, record.name, record.phone, record.email, record.region, record.apartment,
    record.planned_date, programLabels[record.program], stayLabels[record.stay_option] ?? '', record.question, '동의'
  ];
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: env.HANDAL_SHEETS_SECRET, row }),
    redirect: 'follow',
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json') ||
      new URL(response.url).origin !== 'https://script.googleusercontent.com' ||
      (await response.json()).ok !== true) throw new Error('Sheets write was not confirmed');
}

const pagesOrigin = 'https://doumman8204.github.io';

function validate(input) {
  if (!input || typeof input !== 'object' || input.consent !== 'on') return null;
  const value = {};
  for (const [key, max] of Object.entries(fields)) {
    if (typeof input[key] !== 'string') return null;
    value[key] = input[key].trim();
    if (!value[key] || value[key].length > max) return null;
  }
  const phoneDigits = value.phone.replace(/\D/g, '');
  if (!/^\+?[0-9() -]+$/.test(value.phone) || phoneDigits.length < 8 || phoneDigits.length > 15) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) return null;
  const date = new Date(value.date + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.date) || Number.isNaN(+date) || date.toISOString().slice(0, 10) !== value.date) return null;
  if (!programs.includes(value.program)) return null;
  value.option = value.program === 'malaysia' ? input.option : null;
  if (value.program === 'malaysia' && !options.includes(value.option)) return null;
  return value;
}

async function readInput(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let source = '';
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16384) {
        await reader.cancel();
        return null;
      }
      source += decoder.decode(value, { stream: true });
    }
    return JSON.parse(source + decoder.decode());
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/' && ['GET', 'HEAD'].includes(request.method)) {
      return new Response(request.method === 'HEAD' ? null : html, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'no-referrer' }
      });
    }
    const origin = request.headers.get('Origin');
    const fromPages = url.pathname === '/api/consultations' && origin === pagesOrigin;
    const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (fromPages) headers['Access-Control-Allow-Origin'] = pagesOrigin;
    const reply = (body, status) => Response.json(body, { status, headers });
    if (url.pathname !== '/api/consultations') return reply({ error: '페이지를 찾을 수 없습니다.' }, 404);
    if (fromPages && request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        ...headers,
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type'
      } });
    }
    if (request.method !== 'POST') return reply({ error: '지원하지 않는 요청입니다.' }, 405);
    if (origin && origin !== url.origin && !fromPages) return reply({ error: '요청 출처를 확인해 주세요.' }, 403);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({ error: '입력 형식을 확인해 주세요.' }, 415);
    const input = await readInput(request);
    const value = validate(input);
    if (!value) return reply({ error: '입력 내용을 확인해 주세요. 전화번호와 이메일 형식, 희망일, 동의 여부를 확인할 수 있습니다.' }, 400);
    const id = typeof input.requestId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(input.requestId)
      ? input.requestId : crypto.randomUUID();
    try {
      await env.DB.prepare(`
        INSERT INTO consultations
          (id, submitted_at, name, phone, email, region, apartment, planned_date, program, stay_option, question)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO NOTHING
      `).bind(id, new Date().toISOString(), value.name, value.phone, value.email, value.region,
        value.apartment, value.date, value.program, value.option, value.question).run();
    } catch {
      return reply({ error: '접수를 완료하지 못했습니다.' }, 503);
    }
    if (env.HANDAL_SHEETS_URL || env.HANDAL_SHEETS_SECRET) {
      try {
        const record = await env.DB.prepare('SELECT * FROM consultations WHERE id = ?').bind(id).first();
        await saveToSheet(env, record);
      } catch (error) {
        console.error('Consultation sheet confirmation failed', error?.name ?? 'Error');
        return reply({ id, sheetPending: true }, 202);
      }
    }
    return reply({ id }, 201);
  }
};
