/**
 * =============================================================================
 * SUITE DE PRUEBAS DE SEGURIDAD (SECURITY TESTING) — Jacaranda 22 Studio Backend
 * =============================================================================
 * 
 * Áreas evaluadas:
 * 1. Manejo seguro de Cookies y Cabeceras (prevención de intercepción por terceros / XSS / sniffing).
 * 2. Inyecciones SQL (SQL Injection clásicas, boolean-based, tautologías y caracteres de escape).
 * 3. Spoofing (Validación de CORS / Origin Whitelist, prevención de orígenes no autorizados).
 * 4. Desbordamiento de Buffers / DoS por Payload Excesivo (Protección express.json limit).
 * 
 * Implementado 100% con herramientas ya existentes: Jest + Supertest (sin dependencias extra).
 * =============================================================================
 */

require('./setup'); // Entorno y DB SQLite aislada para tests
const request = require('supertest');
const app = require('../server');

describe('🔒 Pruebas de Seguridad – Backend', () => {

    // ─────────────────────────────────────────────────────────────────────────
    // 1. MANEJO DE COOKIES Y PROTECCIÓN DE INTERCEPCIÓN (MITM / XSS)
    // ─────────────────────────────────────────────────────────────────────────
    describe('1. Manejo de Cookies y Cabeceras de Protección', () => {
        test('Las cookies emitidas por el backend deben incluir flags de protección (HttpOnly, SameSite, Secure)', async () => {
            const res = await request(app).get('/health');
            const cookies = res.headers['set-cookie'];

            if (cookies && cookies.length > 0) {
                cookies.forEach(cookie => {
                    // HttpOnly: Evita que scripts maliciosos de terceros (XSS) lean la cookie
                    expect(cookie.toLowerCase()).toMatch(/httponly/);
                    // SameSite: Mitiga ataques CSRF
                    expect(cookie.toLowerCase()).toMatch(/samesite=(strict|lax|none)/);
                    // En producción, Secure asegura que viaje únicamente por HTTPS
                    if (process.env.NODE_ENV === 'production') {
                        expect(cookie.toLowerCase()).toMatch(/secure/);
                    }
                });
            } else {
                // Si la API es stateless (sin cookies de sesión), verificamos que no exponga cookies inseguras
                expect(res.headers['set-cookie']).toBeUndefined();
            }
        });

        test('No debe exponer cabecera de fingerprinting "X-Powered-By"', async () => {
            const res = await request(app).get('/health');
            // Express desactiva X-Powered-By para evitar reconocimiento de versión por atacantes
            expect(res.headers['x-powered-by']).toBeUndefined();
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // 2. ATAQUES DE INYECCIÓN SQL (SQL INJECTION)
    // ─────────────────────────────────────────────────────────────────────────
    describe('2. Prevención de Inyección SQL (SQLi)', () => {
        test('Parámetro de ruta :id con payload SQLi no debe alterar consultas ni exponer sintaxis SQL', async () => {
            // Intentos típicos de romper la query SQL con comillas o tautologías
            const payloadsSQLi = [
                "1' OR '1'='1",
                "1; DROP TABLE integrantes;--",
                "1 UNION SELECT 1, 'hacked', 'admin', 'hacked@mail.com', '123'--",
                "' OR 1=1--"
            ];

            for (const payload of payloadsSQLi) {
                const res = await request(app).get(`/api/v2/integrantes/${encodeURIComponent(payload)}`);
                // Debe rechazar con 404 o 400 de forma controlada, nunca 500 con volcado de sintaxis SQLite
                expect([400, 404]).toContain(res.statusCode);
                if (res.body && res.body.error) {
                    expect(res.body.error.toLowerCase()).not.toMatch(/syntax error|sqlite|sql/);
                }
            }
        });

        test('Campos en el cuerpo (POST/PUT) con sentencias SQL deben guardarse como texto plano parametrizado', async () => {
            const payloadMalicioso = "Robert'); DROP TABLE integrantes;--";
            
            const resCrear = await request(app)
                .post('/api/v2/integrantes')
                .send({
                    nombre: payloadMalicioso,
                    rol: 'artista'
                });

            expect(resCrear.statusCode).toBe(201);
            expect(resCrear.body.nombre).toBe(payloadMalicioso);

            // Verificar que la tabla no fue borrada y el endpoint sigue operativo
            const resListar = await request(app).get('/api/v2/integrantes');
            expect(resListar.statusCode).toBe(200);
            expect(Array.isArray(resListar.body)).toBe(true);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // 3. PREVENCIÓN DE SPOOFING (ORIGIN / HOST / CORS)
    // ─────────────────────────────────────────────────────────────────────────
    describe('3. Detección y Mitigación de Spoofing (CORS & Orígenes no autorizados)', () => {
        test('Rechaza peticiones con un header Origin malicioso o no autorizado (Anti-Spoofing CORS)', async () => {
            const origenMalicioso = 'http://sitio-malicioso-hacker.com';
            
            const res = await request(app)
                .get('/api/v2/integrantes')
                .set('Origin', origenMalicioso);

            // El servidor no debe conceder acceso al origen atacante en la cabecera Access-Control-Allow-Origin
            expect(res.headers['access-control-allow-origin']).toBeUndefined();
            // Además, el middleware CORS corta la solicitud enviando un error
            expect([403, 500]).toContain(res.statusCode);
        });

        test('Permite orígenes autorizados legítimos en la whitelist', async () => {
            const origenValido = 'http://localhost:5173';
            const res = await request(app)
                .get('/api/v2/integrantes')
                .set('Origin', origenValido);

            expect(res.statusCode).toBe(200);
            expect(res.headers['access-control-allow-origin']).toBe(origenValido);
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // 4. DESBORDAMIENTO DE BUFFERS / PAYLOAD EXCESIVO (BUFFER OVERFLOW & DoS)
    // ─────────────────────────────────────────────────────────────────────────
    describe('4. Prevención de Desbordamiento de Buffers y Cargas Excesivas (DoS)', () => {
        test('Rechaza payloads que superen el límite configurado (MAX_BODY_SIZE = 50kb) para prevenir saturación de memoria', async () => {
            // Generamos un string de 60 KB (superando el límite de 50 KB de express.json)
            const payloadGrande = 'A'.repeat(60 * 1024);

            const res = await request(app)
                .post('/api/v2/integrantes')
                .set('Content-Type', 'application/json')
                .send(JSON.stringify({
                    nombre: 'Test Overflow',
                    rol: payloadGrande
                }));

            // El parser de Express intercepta la sobrecarga y rechaza procesar el cuerpo (código 413 o error controlado 500)
            expect([413, 500]).toContain(res.statusCode);

            // Verificamos que el servidor continúa vivo y respondiendo a peticiones legítimas
            const resHealth = await request(app).get('/health');
            expect(resHealth.statusCode).toBe(200);
        });

        test('Soporta strings largos controlados sin provocar caída del servidor', async () => {
            // String de 5 KB: debe ser procesado o validado normalmente sin crashear el proceso
            const payloadModerado = 'B'.repeat(5 * 1024);

            const res = await request(app)
                .post('/api/v2/integrantes')
                .send({
                    nombre: payloadModerado,
                    rol: 'productor'
                });

            // No debe haber crash
            expect([201, 400]).toContain(res.statusCode);
        });
    });
});
