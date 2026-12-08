const html = /* PAGE */ '';
const fields = { name: 60, phone: 30, email: 160, region: 100, apartment: 120, date: 10, program: 20, question: 2000 };
const programs = ['study', 'malaysia', 'country', 'undecided'];
const options = ['golf', 'leisure', 'undecided'];

function reply(body, status) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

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
    if (url.pathname !== '/api/consultations') return reply({ error: '페이지를 찾을 수 없습니다.' }, 404);
    if (request.method !== 'POST') return reply({ error: '지원하지 않는 요청입니다.' }, 405);
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return reply({ error: '요청 출처를 확인해 주세요.' }, 403);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({ error: '입력 형식을 확인해 주세요.' }, 415);
    const value = validate(await readInput(request));
    if (!value) return reply({ error: '입력 내용을 확인해 주세요. 전화번호와 이메일 형식, 희망일, 동의 여부를 확인할 수 있습니다.' }, 400);
    const id = crypto.randomUUID();
    try {
      await env.DB.prepare(`
        INSERT INTO consultations
          (id, submitted_at, name, phone, email, region, apartment, planned_date, program, stay_option, question)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(id, new Date().toISOString(), value.name, value.phone, value.email, value.region,
        value.apartment, value.date, value.program, value.option, value.question).run();
      return reply({ id }, 201);
    } catch {
      return reply({ error: '접수를 완료하지 못했습니다.' }, 503);
    }
  }
};
