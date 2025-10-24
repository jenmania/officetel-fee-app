
import React, { useState, useMemo, useCallback } from 'react';
import { SheetData } from '../types';
import DataTable from './DataTable';
import GeminiAnalysis from './GeminiAnalysis';
import FileUploader from './FileUploader';
import { defaultMasterData, defaultDetailData } from '../services/seedData';
import { LinkIcon } from '../constants';

const MasterDetailView: React.FC = () => {
  const [masterData, setMasterData] = useState<SheetData>(defaultMasterData);
  const [detailData, setDetailData] = useState<SheetData>(defaultDetailData);
  
  const [masterLinkColumnIndex, setMasterLinkColumnIndex] = useState<number>(0); // '호실' (기본값)
  const [detailLinkColumnIndex, setDetailLinkColumnIndex] = useState<number>(3); // '호실' (기본값)
  
  const [masterHeaderRow, setMasterHeaderRow] = useState(0);
  const [detailHeaderRow, setDetailHeaderRow] = useState(0);
  
  const [selectedMasterRowIndex, setSelectedMasterRowIndex] = useState<number | null>(null);
  
  const [error, setError] = useState<string | null>(null);

  const handleMasterFileUpload = (data: SheetData) => {
    setMasterData(data);
    setSelectedMasterRowIndex(null); // 새 파일 업로드 시 선택 초기화
    setError(null);
  };

  const handleDetailFileUpload = (data: SheetData) => {
    setDetailData(data);
    setError(null);
  };

  const handleFileError = (err: Error) => {
    setError(err.message);
  };

  const handleMasterRowSelect = useCallback((rowIndex: number) => {
    setSelectedMasterRowIndex(rowIndex);
  }, []);

  const selectedMasterRecord = useMemo(() => {
    if (masterData && selectedMasterRowIndex !== null && selectedMasterRowIndex !== masterHeaderRow) {
      return masterData[selectedMasterRowIndex] || null;
    }
    return null;
  }, [selectedMasterRowIndex, masterData, masterHeaderRow]);

  const filteredDetailData = useMemo(() => {
    if (!selectedMasterRecord || !detailData || masterLinkColumnIndex < 0 || detailLinkColumnIndex < 0) {
      return detailData || [];
    }
    const linkValue = selectedMasterRecord[masterLinkColumnIndex];
    if (linkValue === undefined) {
      return detailData || []; // 링크 값이 없으면 전체 디테일 표시
    }
    const detailHeaders = detailData[detailHeaderRow] || [];
    const filteredRows = detailData.filter((row, index) => {
      // 헤더 행이 아니고, 링크 열의 값이 일치하는 경우
      return index !== detailHeaderRow && String(row[detailLinkColumnIndex]).trim() === String(linkValue).trim();
    });
    return [detailHeaders, ...filteredRows];
  }, [selectedMasterRecord, detailData, masterLinkColumnIndex, detailLinkColumnIndex, detailHeaderRow]);

  const detailDataForAnalysis = useMemo(() => {
    return filteredDetailData.length > 1 ? filteredDetailData.slice(1) : [];
  }, [filteredDetailData]);

  // 숫자 입력 필드의 최대값 계산
  const maxMasterColIndex = masterData?.[masterHeaderRow]?.length - 1 ?? 0;
  const maxDetailColIndex = detailData?.[detailHeaderRow]?.length - 1 ?? 0;

  return (
    <div className="space-y-8">
       {error && <div className="p-4 my-2 bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300 rounded-lg">{error}</div>}

       <section className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
          <h2 className="text-xl font-semibold mb-2">데이터 소스 설정</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-4">
            Google Sheets에서 다운로드한 '관리원부'(마스터)와 '관리비청구'(디테일) 파일을 업로드하세요.
            앱은 초기 샘플 데이터로 시작합니다.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-200 dark:border-gray-700">
              <FileUploader id="master-file" title="마스터 데이터 (관리원부)" onFileUpload={handleMasterFileUpload} onError={handleFileError} disabled={false} />
              <FileUploader id="detail-file" title="디테일 데이터 (관리비청구)" onFileUpload={handleDetailFileUpload} onError={handleFileError} disabled={false} />
          </div>
          <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
            <h3 className="text-lg font-semibold flex items-center gap-2 text-gray-800 dark:text-gray-200">
                <LinkIcon className="w-5 h-5" /> 테이블 연결 설정
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">두 테이블을 연결할 기준 필드(열)의 번호를 입력하세요. (0부터 시작)</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
                <div>
                    <label htmlFor="master-link-col" className="block text-sm font-medium text-gray-700 dark:text-gray-300">마스터 연결 필드</label>
                    <input 
                        type="number" id="master-link-col" 
                        value={masterLinkColumnIndex}
                        onChange={(e) => setMasterLinkColumnIndex(parseInt(e.target.value, 10))}
                        min="0" max={maxMasterColIndex}
                        className="mt-1 block w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    />
                </div>
                <div>
                    <label htmlFor="detail-link-col" className="block text-sm font-medium text-gray-700 dark:text-gray-300">디테일 연결 필드</label>
                    <input 
                        type="number" id="detail-link-col" 
                        value={detailLinkColumnIndex}
                        onChange={(e) => setDetailLinkColumnIndex(parseInt(e.target.value, 10))}
                        min="0" max={maxDetailColIndex}
                        className="mt-1 block w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    />
                </div>
            </div>
          </div>
      </section>

      <DataTable
        title="마스터: 관리원부"
        data={masterData || []}
        onRowClick={handleMasterRowSelect}
        selectedRowIndex={selectedMasterRowIndex}
        headerRowIndex={masterHeaderRow}
        onHeaderRowChange={setMasterHeaderRow}
        linkColumnIndex={masterLinkColumnIndex}
        emptyMessage="마스터 데이터 파일을 업로드해주세요."
      />

      <DataTable
        title="디테일: 관리비청구"
        data={filteredDetailData}
        emptyMessage={!selectedMasterRecord ? "마스터 테이블에서 항목을 선택하세요." : "일치하는 디테일 데이터가 없습니다."}
        headerRowIndex={detailHeaderRow}
        onHeaderRowChange={setDetailHeaderRow}
        linkColumnIndex={detailLinkColumnIndex}
      />

      <GeminiAnalysis 
        masterRecord={selectedMasterRecord}
        detailData={detailDataForAnalysis}
      />
    </div>
  );
};

export default MasterDetailView;
