import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { SheetData } from '../types';
import { getTableData, DatabaseSchema, getApiErrorMessage } from '../services/apiService';
import DataTable from './DataTable';

interface BillingInquiryViewProps {
  schema: DatabaseSchema | null;
}

const BillingInquiryView: React.FC<BillingInquiryViewProps> = ({ schema }) => {
  const [allTableNames, setAllTableNames] = useState<string[]>([]);
  
  const [selectedMasterTable, setSelectedMasterTable] = useState<string>('');
  const [selectedDetailTable, setSelectedDetailTable] = useState<string>('');
  
  const [masterData, setMasterData] = useState<SheetData | null>(null);
  const [detailData, setDetailData] = useState<SheetData | null>(null);
  
  const [masterLinkColumnIndex, setMasterLinkColumnIndex] = useState<number>(0);
  const [detailLinkColumnIndex, setDetailLinkColumnIndex] = useState<number>(3);
  
  const [masterHeaderRow, setMasterHeaderRow] = useState(0);
  const [detailHeaderRow, setDetailHeaderRow] = useState(0);

  const [selectedMasterRowIndex, setSelectedMasterRowIndex] = useState<number | null>(null);
  
  const [isLoadingMaster, setIsLoadingMaster] = useState<boolean>(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // prop으로 받은 스키마로부터 초기 데이터 로드
  useEffect(() => {
    if (!schema) return;

    setError(null);
    try {
      const tables = schema.schemas.map(s => s.tableName);
      setAllTableNames(tables);
      
      // 기본 테이블이 존재하면 설정
      const defaultMaster = '관리원부 (masterData)';
      const defaultDetail = '관리비청구 (detailData)';
      if (tables.includes(defaultMaster)) {
          setSelectedMasterTable(defaultMaster);
      } else if (tables.length > 0) {
          setSelectedMasterTable(tables[0]);
      }
      if (tables.includes(defaultDetail)) {
          setSelectedDetailTable(defaultDetail);
      } else if (tables.length > 1) {
          setSelectedDetailTable(tables[1]);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
      console.error(err);
    }
  }, [schema]);

  // selectedMasterTable이 변경될 때 마스터 테이블 데이터를 로드
  useEffect(() => {
    if (!selectedMasterTable) return;
    const loadMaster = async () => {
      setIsLoadingMaster(true);
      setSelectedMasterRowIndex(null);
      try {
        const data = await getTableData(selectedMasterTable);
        setMasterData(data);
      } catch (err) {
        setError(`'${selectedMasterTable}' 테이블 로딩 실패: ${getApiErrorMessage(err)}`);
        setMasterData(null);
      } finally {
        setIsLoadingMaster(false);
      }
    };
    loadMaster();
  }, [selectedMasterTable]);
  
  // selectedDetailTable이 변경될 때 디테일 테이블 데이터를 로드
  useEffect(() => {
    if (!selectedDetailTable) return;
    const loadDetail = async () => {
      setIsLoadingDetail(true);
      try {
        const data = await getTableData(selectedDetailTable);
        setDetailData(data);
      } catch (err) {
        setError(`'${selectedDetailTable}' 테이블 로딩 실패: ${getApiErrorMessage(err)}`);
        setDetailData(null);
      } finally {
        setIsLoadingDetail(false);
      }
    };
    loadDetail();
  }, [selectedDetailTable]);

   // 스키마 관계에 따라 디테일 테이블과 연결 컬럼을 자동 선택
  useEffect(() => {
    if (!schema || !selectedMasterTable) return;

    const relation = schema.relations.find(r => r.toTable === selectedMasterTable);
    if (relation) {
        if (allTableNames.includes(relation.fromTable)) {
            setSelectedDetailTable(relation.fromTable);
            
            const masterFields = schema.schemas.find(s => s.tableName === relation.toTable)?.fields.map(f => f.name) || [];
            const detailFields = schema.schemas.find(s => s.tableName === relation.fromTable)?.fields.map(f => f.name) || [];

            setMasterLinkColumnIndex(masterFields.indexOf(relation.toColumn));
            setDetailLinkColumnIndex(detailFields.indexOf(relation.fromColumn));
        }
    }
  }, [selectedMasterTable, schema, allTableNames]);

  const handleMasterRowSelect = useCallback((rowIndex: number) => {
    setSelectedMasterRowIndex(rowIndex);
  }, []);
  
  const { filteredDetailData } = useMemo(() => {
    if (selectedMasterRowIndex === null || !masterData || !detailData || selectedMasterRowIndex === masterHeaderRow || masterLinkColumnIndex < 0 || detailLinkColumnIndex < 0) {
      return { filteredDetailData: [] };
    }
    const masterRecord = masterData[selectedMasterRowIndex];
    if (!masterRecord) {
       return { filteredDetailData: [] };
    }
    const linkValue = masterRecord[masterLinkColumnIndex];
    if (linkValue === undefined) {
      return { filteredDetailData: [] };
    }
    const detailHeaders = detailData[detailHeaderRow] || [];
    const filteredRows = detailData.filter((row, index) => {
      return index !== detailHeaderRow && row[detailLinkColumnIndex] === linkValue;
    });
    return { filteredDetailData: [detailHeaders, ...filteredRows] };
  }, [selectedMasterRowIndex, masterData, detailData, masterLinkColumnIndex, detailLinkColumnIndex, masterHeaderRow, detailHeaderRow]);
  
  if (error) {
     return <div className="p-4 my-2 bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300 rounded-lg">{error}</div>;
  }
  
  if (allTableNames.length === 0) {
      return (
          <div className="max-w-4xl mx-auto space-y-8 text-center">
              <section className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
                  <h2 className="text-xl font-semibold mb-4">데이터 없음</h2>
                  <p className="text-gray-600 dark:text-gray-400">
                      표시할 테이블이 없습니다.
                      <br />
                      '데이터베이스 관리' 메뉴에서 데이터를 생성하거나 업로드해주세요.
                  </p>
              </section>
          </div>
      );
  }

  return (
    <div className="space-y-8">
       <section className="bg-white dark:bg-gray-800 p-4 rounded-lg shadow-lg">
          <h2 className="text-xl font-semibold">저장된 데이터 조회 설정</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
              <div>
                  <label htmlFor="master-table-select-inquiry" className="block text-sm font-medium text-gray-700 dark:text-gray-300">마스터 테이블</label>
                  <select id="master-table-select-inquiry" value={selectedMasterTable} onChange={e => setSelectedMasterTable(e.target.value)} className="mt-1 block w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm">
                       <option value="" disabled>테이블 선택...</option>
                       {allTableNames.map(name => <option key={name} value={name}>{name}</option>)}
                  </select>
              </div>
              <div>
                   <label htmlFor="detail-table-select-inquiry" className="block text-sm font-medium text-gray-700 dark:text-gray-300">디테일 테이블</label>
                  <select id="detail-table-select-inquiry" value={selectedDetailTable} onChange={e => setSelectedDetailTable(e.target.value)} className="mt-1 block w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm">
                      <option value="" disabled>테이블 선택...</option>
                      {allTableNames.map(name => <option key={name} value={name}>{name}</option>)}
                  </select>
              </div>
          </div>
      </section>

      <DataTable
        title={`마스터: ${selectedMasterTable}`}
        data={masterData || []}
        onRowClick={handleMasterRowSelect}
        selectedRowIndex={selectedMasterRowIndex}
        headerRowIndex={masterHeaderRow}
        onHeaderRowChange={setMasterHeaderRow}
        linkColumnIndex={masterLinkColumnIndex}
        emptyMessage={isLoadingMaster ? "데이터 로딩 중..." : "선택된 마스터 테이블 데이터가 없습니다."}
      />
      <DataTable
        title={`디테일: ${selectedDetailTable}`}
        data={filteredDetailData}
        emptyMessage={isLoadingDetail ? "데이터 로딩 중..." : (selectedMasterRowIndex === null ? "마스터 테이블에서 항목을 선택하여 관련 내역을 조회하세요." : "일치하는 디테일 데이터가 없습니다.")}
        headerRowIndex={0}
        linkColumnIndex={detailLinkColumnIndex}
      />
    </div>
  );
};

export default BillingInquiryView;