import React, { useState, useEffect, useCallback } from 'react';
import { SheetData } from '../types';
import { getTableData, getApiErrorMessage } from '../services/apiService';
import DataTable from './DataTable';
import ConnectionError from './ConnectionError';
import { DatabaseIcon } from '../constants';

const SimpleTableView: React.FC = () => {
    const [data, setData] = useState<SheetData | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            // 1. '정보' 테이블에서 전체 데이터를 가져옵니다.
            const fullTableData = await getTableData('정보');

            if (!fullTableData || fullTableData.length < 1) {
                // 데이터가 비어있는 경우
                setData([]);
                return;
            }

            // 2. 'ID' 필드(열)의 인덱스를 찾습니다. (앞뒤 공백 제거 후 'ID'와 일치하는 열)
            const headers = fullTableData[0].map(h => h.trim());
            const idColumnIndex = headers.indexOf('ID');

            if (idColumnIndex === -1) {
                // 'ID' 열을 찾을 수 없는 경우
                throw new Error("'정보' 테이블에서 'ID' 필드(열)을 찾을 수 없습니다.");
            }

            // 3. 'ID' 필드의 데이터만 추출하여 새로운 데이터 배열을 만듭니다.
            const idColumnData: SheetData = fullTableData.map(row => [row[idColumnIndex]]);
            
            setData(idColumnData);

        } catch (err) {
            setError(getApiErrorMessage(err));
            setData(null);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const renderContent = () => {
        if (isLoading) {
            return (
                <div className="flex items-center justify-center h-full p-8">
                    <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-500"></div>
                    <p className="ml-4 text-lg">사용자 데이터 로딩 중...</p>
                </div>
            );
        }

        if (error) {
            return (
                <ConnectionError 
                  title="데이터 조회 오류"
                  message={error}
                  onRetry={fetchData}
                />
            );
        }

        return (
            <DataTable
                title="'정보' 테이블의 ID 목록"
                data={data || []}
                emptyMessage="표시할 데이터가 없습니다. 'user' 데이터베이스에 '정보' 테이블이 있고, 그 안에 'ID' 필드가 존재하는지 확인해주세요."
            />
        );
    }

    return (
        <div className="space-y-6">
            <section className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
                <div className="flex items-center gap-3">
                    <DatabaseIcon/>
                    <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">사용자 데이터 조회</h2>
                </div>
                <p className="text-gray-600 dark:text-gray-400 mt-2">
                  'user' 데이터베이스의 '정보' 테이블에 저장된 'ID' 필드의 모든 데이터를 표시합니다.
                </p>
            </section>
            
            <div className="bg-white dark:bg-gray-800 p-2 rounded-lg shadow-lg">
                {renderContent()}
            </div>
        </div>
    );
};

export default SimpleTableView;