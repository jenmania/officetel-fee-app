import React, { useState } from 'react';
import { BuildingIcon } from '../constants';

interface BuildingSelectorViewProps {
  username: string;
  buildings: string[];
  onBuildingSelect: (buildingName: string) => void;
}

const BuildingSelectorView: React.FC<BuildingSelectorViewProps> = ({ username, buildings, onBuildingSelect }) => {
  const [selectedValue, setSelectedValue] = useState('');

  const handleConfirm = () => {
    if (selectedValue) {
      onBuildingSelect(selectedValue);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <section className="bg-white dark:bg-gray-800 p-8 rounded-lg shadow-lg text-center">
        <div className="flex justify-center items-center mb-4">
          <BuildingIcon className="w-10 h-10 text-blue-500" />
          <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 ml-3">관리 건물 선택</h2>
        </div>
        <p className="text-lg text-gray-600 dark:text-gray-300 mb-6">
          환영합니다, <span className="font-semibold">{username}</span>님!
          <br />
          관리할 건물을 선택해주세요.
        </p>

        <div className="mt-6">
          {buildings.length > 0 ? (
            <div className="space-y-4">
              <select
                aria-label="관리 건물 목록"
                value={selectedValue}
                onChange={(e) => setSelectedValue(e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-lg"
              >
                <option value="">선택...</option>
                {buildings.map((building, index) => (
                  <option key={index} value={building}>
                    {building}
                  </option>
                ))}
              </select>
              <button
                onClick={handleConfirm}
                disabled={!selectedValue}
                className="w-full px-6 py-3 text-lg font-semibold text-white bg-blue-600 rounded-md shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                확인
              </button>
            </div>
          ) : (
            <div className="p-6 bg-yellow-50 dark:bg-yellow-900/30 border border-yellow-200 dark:border-yellow-700 rounded-md">
              <p className="font-semibold text-yellow-800 dark:text-yellow-200">관리중인 건물이 없습니다.</p>
              <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">관리자에게 문의하여 관리할 건물을 배정받으세요.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default BuildingSelectorView;