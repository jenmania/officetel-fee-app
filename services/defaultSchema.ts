import { DatabaseSchema, SchemaTable, SchemaRelation } from './apiService';

const buildingSchemaTable: SchemaTable = {
    tableName: '건물정보 (buildingData)',
    fields: [
        { name: '건물ID', type: 'VARCHAR(255)', constraints: 'PRIMARY KEY', description: '건물을 식별하는 고유 ID' },
        { name: '건물명', type: 'VARCHAR(255)', constraints: 'NOT NULL', description: '건물의 이름' },
        { name: '주소', type: 'VARCHAR(255)', constraints: '', description: '건물의 주소' },
        { name: '총세대수', type: 'INT', constraints: '', description: '건물의 총 세대 수' },
    ]
};

const masterSchemaTable: SchemaTable = {
    tableName: '관리원부 (masterData)',
    fields: [
        { name: '건물ID', type: 'VARCHAR(255)', constraints: 'FOREIGN KEY', description: '건물정보 테이블을 참조하는 외래 키' },
        { name: '호실', type: 'VARCHAR(255)', constraints: 'PRIMARY KEY', description: '각 호실을 식별하는 고유 번호' },
        { name: '소유주', type: 'VARCHAR(255)', constraints: '', description: '호실의 소유주 이름' },
        { name: '연락처', type: 'VARCHAR(255)', constraints: '', description: '소유주 연락처' },
        { name: '입주상태', type: 'VARCHAR(50)', constraints: '', description: '현재 입주 상태 (예: 거주, 공실)' },
    ]
};

const detailSchemaTable: SchemaTable = {
    tableName: '관리비청구 (detailData)',
    fields: [
        { name: '청구ID', type: 'INT', constraints: 'PRIMARY KEY', description: '각 청구 내역의 고유 ID' },
        { name: '항목명', type: 'VARCHAR(255)', constraints: '', description: '관리비 항목 (예: 일반관리비, 전기세)' },
        { name: '청구금액', type: 'INT', constraints: '', description: '항목별 청구 금액' },
        { name: '호실', type: 'VARCHAR(255)', constraints: 'FOREIGN KEY', description: '관리원부 테이블을 참조하는 외래 키' },
        { name: '청구월', type: 'DATE', constraints: '', description: '관리비가 청구된 월' },
        { name: '비고', type: 'TEXT', constraints: '', description: '기타 참고 사항' },
    ]
};

const relations: SchemaRelation[] = [
    {
        fromTable: '관리원부 (masterData)',
        fromColumn: '건물ID',
        toTable: '건물정보 (buildingData)',
        toColumn: '건물ID',
        type: 'One-to-Many',
    },
    {
        fromTable: '관리비청구 (detailData)',
        fromColumn: '호실',
        toTable: '관리원부 (masterData)',
        toColumn: '호실',
        type: 'One-to-Many',
    }
];

export const defaultDatabaseSchema: DatabaseSchema = {
    schemas: [
        buildingSchemaTable,
        masterSchemaTable,
        detailSchemaTable,
    ],
    relations: relations,
};
