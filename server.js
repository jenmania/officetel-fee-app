// server.js (백엔드 메인 파일)
require('dotenv').config();
const express = require('express');
const path = require('path');
const mysql = require('mysql2/promise');
const cors = require('cors');
const { defaultMasterData, defaultDetailData } = require('./seedData');

const app = express();
const port = process.env.PORT || 8080;

// 미들웨어 설정
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// 정적 파일 제공 (선택): 저장된 페이지/이미지 접근용
app.use('/saved_pages', express.static(path.join(__dirname, 'saved_pages')));
app.use('/saved_images', express.static(path.join(__dirname, 'saved_images')));

// 선택된 데이터베이스 및 커넥션 풀 생성
let selectedDatabase = process.env.DB_DATABASE || '';
function createPool(dbName) {
    return mysql.createPool({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: dbName,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
    });
}
let dbPool = createPool(selectedDatabase);

const SCHEMA_STORAGE_TABLE = `_schema_storage`;

const getDefaultSchema = () => ({
    schemas: [{
        tableName: '관리원부 (masterData)',
        fields: defaultMasterData[0].map(name => ({ name, type: 'VARCHAR(255)', constraints: '', description: '' })),
    }, {
        tableName: '관리비청구 (detailData)',
        fields: defaultDetailData[0].map(name => ({ name, type: 'VARCHAR(255)', constraints: '', description: '' })),
    }],
    relations: [{
        fromTable: '관리비청구 (detailData)',
        fromColumn: '호실',
        toTable: '관리원부 (masterData)',
        toColumn: '호실',
        type: 'One-to-Many',
    }],
});

// GET /api/databases - 서버에 존재하는 모든 데이터베이스 목록 조회
app.get('/api/databases', async (req, res) => {
    try {
        const [rows] = await dbPool.query('SHOW DATABASES');
        const databases = rows.map(r => Object.values(r)[0]);
        res.json({ databases });
    } catch (error) {
        console.error('/api/databases Error:', error);
        res.status(500).json({ message: '데이터베이스 목록 조회 중 오류가 발생했습니다.' });
    }
});

// POST /api/use-database - 사용 중인 데이터베이스 변경 (프론트에서 선택한 DB로 연결 변경)
app.post('/api/use-database', async (req, res) => {
    const { database } = req.body || {};
    if (!database) return res.status(400).json({ message: 'database 파라미터가 필요합니다.' });
    try {
        const [rows] = await dbPool.query('SHOW DATABASES');
        const databases = rows.map(r => Object.values(r)[0]);
        if (!databases.includes(database)) return res.status(404).json({ message: '존재하지 않는 데이터베이스입니다.' });
        selectedDatabase = database;
        try { await dbPool.end(); } catch(e) {}
        dbPool = createPool(selectedDatabase);
        res.json({ message: `기본 연결 데이터베이스를 '${database}'(으)로 변경했습니다.` });
    } catch (error) {
        console.error('/api/use-database Error:', error);
        res.status(500).json({ message: '데이터베이스 변경 중 오류가 발생했습니다.' });
    }
});

// GET /api/schema - 저장된 스키마(JSON)를 조회하거나 기본 스키마 반환
app.get('/api/schema', async (req, res) => {
    try {
        const [rows] = await dbPool.query(`SELECT schema_json FROM ${SCHEMA_STORAGE_TABLE} WHERE id = 1`);
        if (rows.length > 0) {
            let schema = rows[0].schema_json;
            if (typeof schema === 'string') {
                try { schema = JSON.parse(schema); } catch(e) { return res.status(500).json({ message: '스키마 JSON 파싱 오류' }); }
            }
            return res.json(schema);
        }
        res.json(getDefaultSchema());
    } catch (error) {
        if (error && error.code === 'ER_NO_SUCH_TABLE') return res.status(404).json({ message: '스키마가 아직 생성되지 않았습니다.' });
        console.error('GET /schema Error:', error);
        res.status(500).json({ message: '스키마 조회 중 오류 발생' });
    }
});

// GET /api/tables/:tableName - 특정 테이블의 데이터를 시트 형식([headers, ...rows])으로 반환
app.get('/api/tables/:tableName', async (req, res) => {
    const { tableName } = req.params;
    try {
        const [schemaRows] = await dbPool.query(`SELECT schema_json FROM ${SCHEMA_STORAGE_TABLE} WHERE id = 1`);
        if (schemaRows.length === 0) return res.status(404).json({ message: '스키마를 찾을 수 없습니다.' });
        let schema = schemaRows[0].schema_json;
        if (typeof schema === 'string') {
            try { schema = JSON.parse(schema); } catch(e) {}
        }
        const allowed = Array.isArray(schema.schemas) ? schema.schemas.map(s => s.tableName) : [];
        if (!allowed.includes(tableName)) return res.status(400).json({ message: `허용되지 않은 테이블 이름입니다: ${tableName}` });
        const [rows] = await dbPool.query(`SELECT * FROM \`${tableName}\``);
        if (!rows || rows.length === 0) return res.json([]);
        const headers = Object.keys(rows[0]);
        const data = rows.map(r => headers.map(h => (r[h] === null || r[h] === undefined) ? '' : String(r[h])));
        res.json([headers, ...data]);
    } catch (error) {
        console.error(`GET /tables/${tableName} Error:`, error);
        res.status(500).json({ message: `테이블 데이터 조회 중 오류 발생: ${tableName}` });
    }
});

// GET /api/tables/:tableName/fields/:fieldName - 특정 테이블의 특정 필드 값 목록 반환
// Query params: distinct=true|false, limit=1..1000 (default 100), offset>=0 (default 0), nonEmpty=true|false
app.get('/api/tables/:tableName/fields/:fieldName', async (req, res) => {
    const { tableName, fieldName } = req.params;
    const { distinct = 'false', limit = '100', offset = '0', nonEmpty = 'false' } = req.query || {};
    try {
        // 스키마에서 허용된 테이블/필드만 조회하여 보안 강화
        const [schemaRows] = await dbPool.query(`SELECT schema_json FROM ${SCHEMA_STORAGE_TABLE} WHERE id = 1`);
        if (schemaRows.length === 0) return res.status(404).json({ message: '스키마를 찾을 수 없습니다.' });
        let schema = schemaRows[0].schema_json;
        if (typeof schema === 'string') {
            try { schema = JSON.parse(schema); } catch(e) { return res.status(500).json({ message: '스키마 JSON 파싱 오류' }); }
        }
        const tableSchema = (schema.schemas || []).find(s => s.tableName === tableName);
        if (!tableSchema) return res.status(400).json({ message: `허용되지 않은 테이블 이름입니다: ${tableName}` });
        const fieldAllowed = (tableSchema.fields || []).some(f => f.name === fieldName);
        if (!fieldAllowed) return res.status(400).json({ message: `해당 테이블에 존재하지 않는 필드입니다: ${fieldName}` });

        const distinctFlag = String(distinct).toLowerCase() === 'true';
        let lim = parseInt(String(limit), 10);
        let off = parseInt(String(offset), 10);
        if (!Number.isFinite(lim) || lim <= 0) lim = 100; // 기본 100
        if (lim > 1000) lim = 1000; // 상한
        if (!Number.isFinite(off) || off < 0) off = 0;
        const nonEmptyFlag = String(nonEmpty).toLowerCase() === 'true';

        // 안전한 식별자 사용: 스키마 검증 + 백틱 인용
        const selectKeyword = distinctFlag ? 'DISTINCT ' : '';
        const whereClause = nonEmptyFlag ? `WHERE \`${fieldName}\` IS NOT NULL AND \`${fieldName}\` <> ''` : '';
        const sql = `SELECT ${selectKeyword}\`${fieldName}\` AS value FROM \`${tableName}\` ${whereClause} LIMIT ? OFFSET ?`;
        const [rows] = await dbPool.query(sql, [lim, off]);
        const values = rows.map(r => (r.value === null || r.value === undefined) ? '' : String(r.value));
        res.json({ table: tableName, field: fieldName, distinct: distinctFlag, limit: lim, offset: off, count: values.length, values });
    } catch (error) {
        console.error(`GET /api/tables/${req.params.tableName}/fields/${req.params.fieldName} Error:`, error);
        res.status(500).json({ message: '필드 데이터 조회 중 오류 발생' });
    }
});

// POST /api/database/reset - 현재 커넥션된 데이터베이스를 기본 스키마와 시드 데이터로 초기화
app.post('/api/database/reset', async (req, res) => {
    const connection = await dbPool.getConnection();
    try {
        await connection.beginTransaction();
        const defaultSchema = getDefaultSchema();
        await connection.query(`DROP TABLE IF EXISTS \`관리원부 (masterData)\`, \`관리비청구 (detailData)\`, \`${SCHEMA_STORAGE_TABLE}\``);
        await connection.query(`CREATE TABLE ${SCHEMA_STORAGE_TABLE} (id INT PRIMARY KEY, schema_json JSON)`);
        await connection.query(`INSERT INTO ${SCHEMA_STORAGE_TABLE} (id, schema_json) VALUES (1, ?)`, [JSON.stringify(defaultSchema)]);
        for (const table of defaultSchema.schemas) {
            const cols = table.fields.map(f => `\`${f.name}\` ${f.type}`).join(', ');
            await connection.query(`CREATE TABLE \`${table.tableName}\` (${cols})`);
        }
        const masterHeaders = defaultMasterData[0].map(h => `\`${h}\``).join(',');
        const masterValues = defaultMasterData.slice(1).map(row => connection.format('(?)', [row]));
        if (masterValues.length) await connection.query(`INSERT INTO \`관리원부 (masterData)\` (${masterHeaders}) VALUES ${masterValues.join(',')}`);
        const detailHeaders = defaultDetailData[0].map(h => `\`${h}\``).join(',');
        const detailValues = defaultDetailData.slice(1).map(row => connection.format('(?)', [row]));
        if (detailValues.length) await connection.query(`INSERT INTO \`관리비청구 (detailData)\` (${detailHeaders}) VALUES ${detailValues.join(',')}`);
        await connection.commit();
        res.json({ message: '데이터베이스가 성공적으로 초기화되었습니다.' });
    } catch (error) {
        await connection.rollback();
        console.error('POST /database/reset Error:', error);
        res.status(500).json({ message: '데이터베이스 초기화 중 오류 발생' });
    } finally {
        connection.release();
    }
});

// POST /api/schema - 스키마와 테이블 데이터를 저장(테이블 생성/삭제/삽입 처리)
app.post('/api/schema', async (req, res) => {
    const { schema, newTablesData, originalSchema } = req.body || {};
    if (!schema || !Array.isArray(schema.schemas)) {
        return res.status(400).json({ message: '유효한 schema가 필요합니다.' });
    }
    const connection = await dbPool.getConnection();
    try {
        await connection.beginTransaction();
        const newTableNames = new Set((schema?.schemas || []).map(s => s.tableName));
        const originalTableNames = new Set(((originalSchema && Array.isArray(originalSchema.schemas)) ? originalSchema.schemas : []).map(s => s.tableName));
        for (const tableName of originalTableNames) {
            if (!newTableNames.has(tableName)) await connection.query(`DROP TABLE IF EXISTS \`${tableName}\``);
        }
        const tablesData = newTablesData || {};
        for (const tableName in tablesData) {
            if (originalTableNames.has(tableName)) continue;
            const tableSchema = schema.schemas.find(s => s.tableName === tableName);
            const tableData = tablesData[tableName];
            if (!tableSchema || !tableData || tableData.length < 1) continue;
            const cols = tableSchema.fields.map(f => `\`${f.name}\` ${f.type || 'VARCHAR(255)'}`).join(', ');
            await connection.query(`CREATE TABLE \`${tableName}\` (${cols})`);
            const headers = tableData[0].map(h => `\`${h}\``).join(',');
            const values = tableData.slice(1).map(row => connection.format('(?)', [row]));
            if (values.length) await connection.query(`INSERT INTO \`${tableName}\` (${headers}) VALUES ${values.join(',')}`);
        }
        await connection.query(`CREATE TABLE IF NOT EXISTS ${SCHEMA_STORAGE_TABLE} (id INT PRIMARY KEY, schema_json JSON)`);
        await connection.query(`REPLACE INTO ${SCHEMA_STORAGE_TABLE} (id, schema_json) VALUES (1, ?)`, [JSON.stringify(schema)]);
        await connection.commit();
        res.json({ message: '스키마와 데이터가 성공적으로 저장되었습니다.' });
    } catch (error) {
        await connection.rollback();
        console.error('POST /schema Error:', error);
        res.status(500).json({ message: '스키마 저장 중 오류 발생' });
    } finally {
        connection.release();
    }
});

// POST /api/auth/login - 사용자 로그인 및 관리건물 목록 조회
// Body: { id: string, password: string, database?: string } (database 기본값: 'user')
// 동작:
// 1) 지정 DB(기본 'user')의 `정보` 테이블에서 ID 검색 -> 없으면 '아이디가 존재하지 않습니다.'
// 2) 비밀번호 비교 -> 불일치면 '비밀번호가 일치 하지 않습니다.'
// 3) 일치하면 동일 DB의 `관리건물` 테이블에서 ID로 검색하여 `관리건물` 필드 목록 반환
app.post('/api/auth/login', async (req, res) => {
    try {
        const { id, password, database } = req.body || {};
        const dbName = (typeof database === 'string' && database.trim()) ? database.trim() : 'user';
        if (!id || !password) {
            return res.status(400).json({ ok: false, code: 'BAD_REQUEST', message: 'id와 password가 모두 필요합니다.' });
        }

        // 로그인은 전역 연결(selectedDatabase)을 바꾸지 않고, 지정 DB에 임시로 접속하여 수행
        const tempPool = createPool(dbName);
        const conn = await tempPool.getConnection();
        try {
            // 1) ID 존재 여부 및 비밀번호 조회
            const [userRows] = await conn.query(
                'SELECT `ID`, `비밀번호` FROM `정보` WHERE `ID` = ? LIMIT 1',
                [String(id)]
            );
            if (!userRows || userRows.length === 0) {
                return res.status(200).json({ ok: false, code: 'ID_NOT_FOUND', message: '아이디가 존재하지 않습니다.' });
            }

            const userRow = userRows[0];
            const storedPw = (userRow && (userRow['비밀번호'] ?? userRow.password ?? userRow.pw)) ?? '';
            if (String(storedPw) !== String(password)) {
                return res.status(200).json({ ok: false, code: 'PASSWORD_MISMATCH', message: '비밀번호가 일치 하지 않습니다.' });
            }

            // 3) 관리건물 목록 조회
            try {
                const [buildingRows] = await conn.query(
                    'SELECT `관리건물` AS buildingName FROM `관리건물` WHERE `ID` = ?',
                    [String(id)]
                );

                const buildingsRaw = [];
                if (Array.isArray(buildingRows)) {
                    for (const row of buildingRows) {
                        if (row && typeof row === 'object' && 'buildingName' in row) {
                            const buildingName = row['buildingName'];
                            if (buildingName !== null && buildingName !== undefined && String(buildingName).trim() !== '') {
                                buildingsRaw.push(buildingName);
                            }
                        }
                    }
                }
                
                // 고유값 정리
                const seen = new Set();
                const buildings = [];
                for (const b of buildingsRaw) {
                    const key = String(b);
                    if (!seen.has(key)) { seen.add(key); buildings.push(key); }
                }

                if (buildings.length === 0) {
                    return res.status(200).json({ ok: true, code: 'NO_BUILDINGS', message: '관리중인 건물이 없습니다.', buildings: [] });
                }
                return res.status(200).json({ ok: true, code: 'BUILDINGS_FOUND', buildings });
            } catch (err) {
                // 관리건물 테이블이 없거나 스키마 이슈인 경우: 사용자 관점에서는 "없음"으로 처리
                if (err && (err.code === 'ER_NO_SUCH_TABLE' || err.code === 'ER_BAD_FIELD_ERROR')) {
                    return res.status(200).json({ ok: true, code: 'NO_BUILDINGS', message: '관리중인 건물이 없습니다.', buildings: [] });
                }
                throw err;
            }
        } finally {
            conn.release();
            try { await tempPool.end(); } catch (e) {}
        }
    } catch (error) {
        // 데이터베이스가 없거나 접속 오류인 경우 안내
        if (error && (error.code === 'ER_BAD_DB_ERROR' || error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED')) {
            return res.status(500).json({ ok: false, code: 'DB_CONNECTION_ERROR', message: `데이터베이스(${(req.body && req.body.database) || 'user'}) 접속 중 오류가 발생했습니다.` });
        }
        console.error('POST /api/auth/login Error:', error);
        res.status(500).json({ ok: false, code: 'INTERNAL_ERROR', message: '로그인 처리 중 오류가 발생했습니다.' });
    }
});

// 서버 시작
app.listen(port, () => {
    console.log(`백엔드 서버가 http://localhost:${port} 에서 실행 중입니다.`);
    if (process.env.K_SERVICE) {
        console.log('Google Cloud Run 환경에서 실행 중입니다.');
    }
    console.log('프론트엔드와 연결하려면 apiService.ts의 API_BASE_URL을 수정하세요.');
});

// POST /api/databases - 새로운 데이터베이스 생성(선택적으로 기본 스키마 및 시드 데이터로 초기화)
app.post('/api/databases', async (req, res) => {
    const { database, initialize } = req.body || {};
    if (!database || typeof database !== 'string') return res.status(400).json({ message: 'database 파라미터(문자열)가 필요합니다.' });
    // basic name validation: allow letters, numbers, underscore, hyphen, spaces and parentheses
    if (!/^[\w\-\s()]+$/.test(database)) return res.status(400).json({ message: '유효하지 않은 데이터베이스 이름입니다.' });

    // create a temporary root pool (no default database) to run CREATE DATABASE
    const rootPool = mysql.createPool({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        waitForConnections: true,
        connectionLimit: 5,
        queueLimit: 0,
    });

    try {
        // create database if not exists
        await rootPool.query(`CREATE DATABASE IF NOT EXISTS \`${database}\``);

        // if initialize flag is truthy, initialize schema and seed data in the new DB
        if (initialize) {
            const newPool = createPool(database);
            const connection = await newPool.getConnection();
            try {
                await connection.beginTransaction();
                const defaultSchema = getDefaultSchema();
                // drop existing tables that we will recreate
                await connection.query(`DROP TABLE IF EXISTS \`관리원부 (masterData)\`, \`관리비청구 (detailData)\`, \`${SCHEMA_STORAGE_TABLE}\``);
                await connection.query(`CREATE TABLE ${SCHEMA_STORAGE_TABLE} (id INT PRIMARY KEY, schema_json JSON)`);
                await connection.query(`INSERT INTO ${SCHEMA_STORAGE_TABLE} (id, schema_json) VALUES (1, ?)`, [JSON.stringify(defaultSchema)]);
                for (const table of defaultSchema.schemas) {
                    const cols = table.fields.map(f => `\`${f.name}\` ${f.type}`).join(', ');
                    await connection.query(`CREATE TABLE \`${table.tableName}\` (${cols})`);
                }
                // seed master data
                const masterHeaders = defaultMasterData[0].map(h => `\`${h}\``).join(',');
                const masterValues = defaultMasterData.slice(1).map(row => connection.format('(?)', [row]));
                if (masterValues.length) await connection.query(`INSERT INTO \`관리원부 (masterData)\` (${masterHeaders}) VALUES ${masterValues.join(',')}`);
                // seed detail data
                const detailHeaders = defaultDetailData[0].map(h => `\`${h}\``).join(',');
                const detailValues = defaultDetailData.slice(1).map(row => connection.format('(?)', [row]));
                if (detailValues.length) await connection.query(`INSERT INTO \`관리비청구 (detailData)\` (${detailHeaders}) VALUES ${detailValues.join(',')}`);
                await connection.commit();
            } catch (err) {
                await connection.rollback();
                throw err;
            } finally {
                connection.release();
                try { await newPool.end(); } catch(e) {}
            }
        }

        res.json({ message: `데이터베이스 '${database}' 생성 완료${initialize ? ' 및 초기화' : ''}.` });
    } catch (error) {
        console.error('POST /api/databases Error:', error);
        res.status(500).json({ message: '데이터베이스 생성 중 오류 발생', error: error.message });
    } finally {
        try { await rootPool.end(); } catch(e) {}
    }
});

// POST /api/databases/delete - 데이터베이스 삭제 (주의: 영구 삭제)
app.post('/api/databases/delete', async (req, res) => {
    const { database, confirm } = req.body || {};
    if (!database || typeof database !== 'string') return res.status(400).json({ message: 'database 파라미터(문자열)가 필요합니다.' });
    // 안전: 삭제는 confirm:true가 있어야 진행
    if (!confirm) return res.status(400).json({ message: '삭제를 수행하려면 { confirm: true }를 함께 전송해야 합니다.' });
    // 이름 검증(기본 ASCII + 공백/괄호 허용). 필요시 정규식 확장 가능
    if (!/^[\w\-\s()]+$/.test(database)) return res.status(400).json({ message: '유효하지 않은 데이터베이스 이름입니다.' });

    const rootPool = mysql.createPool({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        waitForConnections: true,
        connectionLimit: 5,
        queueLimit: 0,
    });

    try {
        // Drop database safely using backticks
        await rootPool.query(`DROP DATABASE IF EXISTS \`${database}\``);
        res.json({ message: `데이터베이스 '${database}' 가 삭제되었습니다.` });
    } catch (error) {
        console.error('POST /api/databases/delete Error:', error);
        res.status(500).json({ message: '데이터베이스 삭제 중 오류 발생', error: error.message });
    } finally {
        try { await rootPool.end(); } catch(e) {}
    }
});