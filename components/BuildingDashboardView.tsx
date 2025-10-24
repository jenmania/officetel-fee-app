import React from 'react';
import { BuildingIcon, UserGroupIcon, BillingIcon, GearIcon } from '../constants';

interface BuildingDashboardViewProps {
  buildingName: string | null;
  username: string;
}

const DashboardCard: React.FC<{ icon: React.ReactNode; title: string; description: string; onClick?: () => void }> = ({ icon, title, description, onClick }) => (
    <div 
        onClick={onClick}
        className={`bg-white dark:bg-gray-700/50 p-6 rounded-lg shadow-md flex items-start space-x-4 transition-all duration-300 hover:shadow-xl hover:scale-105 ${onClick ? 'cursor-pointer' : ''}`}
    >
        <div className="flex-shrink-0 bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-300 rounded-lg p-3">
            {icon}
        </div>
        <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
            <p className="mt-1 text-gray-500 dark:text-gray-400">{description}</p>
        </div>
    </div>
);

const BuildingDashboardView: React.FC<BuildingDashboardViewProps> = ({ buildingName, username }) => {
  if (!buildingName) {
    return (
        <div className="text-center p-8">
            <h2 className="text-xl font-semibold">건물이 선택되지 않았습니다.</h2>
            <p className="mt-2 text-gray-600 dark:text-gray-400">'홈'으로 이동하여 관리할 건물을 선택해주세요.</p>
        </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <section className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 flex items-center">
                    <BuildingIcon className="w-8 h-8 mr-3 text-blue-500"/>
                    {buildingName} 대시보드
                </h2>
                <p className="mt-1 text-gray-600 dark:text-gray-400">
                    <span className="font-semibold">{username}</span>님, 환영합니다! 여기서 <span className="font-semibold">{buildingName}</span>의 모든 것을 관리하세요.
                </p>
            </div>
            <button className="px-4 py-2 text-sm font-medium text-white bg-gray-600 rounded-md shadow-sm hover:bg-gray-700">
                건물 정보 수정
            </button>
        </div>
      </section>

      <section>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <DashboardCard 
                icon={<UserGroupIcon className="w-6 h-6" />}
                title="입주자 관리"
                description="입주자 정보, 계약 상태 및 연락처를 확인하고 관리합니다."
            />
            <DashboardCard 
                icon={<BillingIcon className="w-6 h-6" />}
                title="관리비 청구"
                description="세대별 관리비 내역을 조회하고, 새로운 고지서를 생성합니다."
            />
            <DashboardCard 
                icon={<GearIcon className="w-6 h-6" />}
                title="시설 관리"
                description="건물 시설 점검 이력을 확인하고, 유지보수 요청을 관리합니다."
            />
             {/* Add more placeholder cards as needed */}
        </div>
      </section>
    </div>
  );
};

export default BuildingDashboardView;