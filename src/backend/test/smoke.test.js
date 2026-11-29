// src/backend/test/smoke.test.js
// Smoke tests – validación rápida de que el servidor levanta y responde en sus recursos principales.
// Diseñado para ejecutarse rápidamente antes de suites pesadas de tests.

require('./setup'); // Redirige SQLite a archivo temporal aislado
const request = require('supertest');
const app = require('../server');

describe('🔥 Smoke Tests – Backend (Jacaranda 22)', () => {
  test('GET /health responde status 200 y mensaje OK', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('status', 'OK');
  });

  test('GET /api/v2/integrantes responde 200 y retorna una lista', async () => {
    const res = await request(app).get('/api/v2/integrantes');
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  test('POST /api/v2/integrantes crea un integrante básico (status 201)', async () => {
    const res = await request(app)
      .post('/api/v2/integrantes')
      .send({ nombre: 'Smoke Tester', rol: 'QA' });
    expect(res.statusCode).toBe(201);
    expect(res.body).toHaveProperty('id');
  });

  test('GET /api/v2/proyectos responde 200 y retorna una lista', async () => {
    const res = await request(app).get('/api/v2/proyectos');
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  test('GET /api/v2/reportes responde 200 y retorna los tipos o resumen general', async () => {
    const res = await request(app).get('/api/v2/reportes?tipo=general');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('tipo', 'general');
  });
});
