import React, { useState, useEffect, useCallback } from 'react';
import Login from './components/Login';
import MasterDetailView from './components/MasterDetailView';
import DatabaseSchemaView from './components/DatabaseSchemaView';
import DatabaseSelectorView from './components/DatabaseSelectorView';
import ConnectionError from './components/ConnectionError';
import InfoPanel from './components/InfoPanel';
import ElectricityMeterView from './components/ElectricityMeterView';
import AskAiView from './components/AskAiView';
import HtmlEditorView from './components/HtmlEditorView';
import SimpleTableView from './components/SimpleTableView';
import BuildingSelectorView from './components/BuildingSelectorView';
import BuildingDashboardView from './components/BuildingDashboardView';
import { getDatabaseSchema, getMysqlDatabases, selectMysqlDatabase, DatabaseSchema, getApiErrorMessage } from './services/apiService';
import { LogoIcon, BuildingIcon, BillingIcon, BillingDetailsIcon, UsageIcon, NotificationIcon, ReceivablesIcon, AccountingIcon, ChevronDownIcon, SchemaIcon, MysqlIcon, QuestionMarkCircleIcon, EditIcon, UserGroupIcon } from './constants';
import axios from 'axios';

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [username, setUsername] = useState('');
  const [selectedBuilding, setSelectedBuilding] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<'masterDetail' | 'databaseSchema' | 'databaseSelector' | 'electricityMeter' | 'askAi' | 'htmlEditor' | 'simpleTableView' | 'buildingSelector' | 'buildingDashboard'>('databaseSelector');
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [openSubmenus, setOpenSubmenus] = useState<Record<string, boolean>>({});
  
  const [schema, setSchema] = useState<DatabaseSchema | null>(null);
  const [schemaState, setSchemaState] = useState<'idle' | 'loading' | 'ready' | 'needs_setup' | 'error'>('idle');
  const [schemaError, setSchemaError] = useState<string | null>(null);

  const [selectedDatabase, setSelectedDatabase] = useState<string>('');
  const [allDatabases, setAllDatabases] = useState<string[]>([]);
  const [dbState, setDbState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [dbError, setDbError] = useState<string|null>(null);
  
  const [managedBuildings, setManagedBuildings] = useState<string[]>([]);


  const handleLoginSuccess = useCallback((user: string) => {
    setUsername(user);
    setIsLoggedIn(true);
  }, []);
  
  const handleGenericLoginSuccess = useCallback((user: string, buildings: string[]) => {
    setUsername(user);
    setManagedBuildings(buildings);
    setIsLoggedIn(true);
    setActiveView('buildingSelector');
    setSelectedBuilding(null);
  }, []);

  const handleBuildingSelect = useCallback((buildingName: string) => {
    setSelectedBuilding(buildingName);
    setActiveView('buildingDashboard');
  }, []);


  const fetchSchema = useCallback(async () => {
    if (!selectedDatabase) {
        setSchema(null);
        setSchemaState('error');
        setSchemaError("작업할 데이터베이스가 선택되지 않았습니다.");
        return;
    }
    setSchemaState('loading');
    setSchemaError(null);
    try {
      const schemaData = await getDatabaseSchema();
      setSchema(schemaData);
      setSchemaState('ready');
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        setSchemaState('needs_setup');
      } else {
        setSchemaState('error');
      }
      setSchemaError(getApiErrorMessage(err));
      setSchema(null);
    }
  }, [selectedDatabase]);

  const handleDatabaseChange = useCallback(async (dbName: string) => {
    try {
        setDbError(null);
        await selectMysqlDatabase(dbName);
        setSelectedDatabase(dbName);
        // 데이터베이스가 변경될 때마다 스키마 상태를 초기화합니다.
        setSchema(null);
        setSchemaState('idle');
    } catch (err) {
        setDbError(getApiErrorMessage(err));
    }
  }, []);

  const fetchDatabases = useCallback(async (dbToSelect?: string) => {
    setDbState('loading');
    setDbError(null);
    try {
      const { databases } = await getMysqlDatabases();
      setAllDatabases(databases);
      
      if (databases.length > 0) {
          if (dbToSelect && databases.includes(dbToSelect)) {
              await handleDatabaseChange(dbToSelect);
          } else if (!selectedDatabase || !databases.includes(selectedDatabase)) {
            await handleDatabaseChange(databases[0]);
          }
          setDbState('ready');
      } else {
          setSelectedDatabase('');
          setDbState('error');
          setDbError("연결할 수 있는 데이터베이스가 없습니다. MySQL 서버에 데이터베이스가 생성되었는지 확인해주세요.");
      }
    } catch (err) {
      setDbError(getApiErrorMessage(err));
      setDbState('error');
    }
  }, [handleDatabaseChange, selectedDatabase]);
  
  const handleDatabaseCreated = useCallback(async (newDbName: string) => {
      // 1. DB 목록을 새로고침하면서 새로 만든 DB를 선택하도록 지시합니다.
      await fetchDatabases(newDbName);
      // 2. 사용자가 결과를 볼 수 있도록 데이터베이스 선택 화면으로 이동합니다.
      setActiveView('databaseSelector');
  }, [fetchDatabases]);

  const handleTablesCreated = useCallback(async () => {
    // 1. 스키마를 다시 로드하여 새 테이블을 반영합니다.
    await fetchSchema();
    // 2. 사용자가 결과를 볼 수 있도록 데이터베이스 관리 화면으로 이동합니다.
    setActiveView('databaseSchema');
  }, [fetchSchema]);


  // 앱 시작 시 데이터베이스 목록을 가져옵니다.
  useEffect(() => {
    if (isLoggedIn) {
      // 일반 사용자가 로그인하면 buildingSelector 뷰로 시작하므로,
      // 관리자('admin')일 때만 데이터베이스를 가져옵니다.
      if (username === 'admin') {
         fetchDatabases();
      }
    }
  }, [isLoggedIn, username, fetchDatabases]);

  // 활성화된 뷰에 따라 필요할 때만 스키마를 가져옵니다.
  useEffect(() => {
    if (!isLoggedIn) return;
    const needsSchema = ['databaseSchema'].includes(activeView);
    if (needsSchema && dbState === 'ready' && schemaState === 'idle' && selectedDatabase) {
        fetchSchema();
    }
  }, [isLoggedIn, activeView, dbState, schemaState, selectedDatabase, fetchSchema]);
  
  const handleRetryDbLoad = useCallback(() => {
    fetchDatabases();
  }, [fetchDatabases]);

  const toggleSubmenu = (menu: string) => {
    if (isSidebarExpanded) {
      setOpenSubmenus(prev => ({ ...prev, [menu]: !prev[menu] }));
    }
  };

  const handleGoHome = () => {
    if (username === 'admin') {
        setActiveView('databaseSelector');
    } else {
        setActiveView('buildingSelector');
    }
    setSelectedBuilding(null);
  }

  const usageMenuItems: { label: string; view: 'electricityMeter' | null }[] = [
      { label: '전기', view: 'electricityMeter' },
      { label: '수도', view: null },
      { label: '난방', view: null },
      { label: '온수', view: null },
      { label: '가스', view: null },
  ];

  const renderContent = () => {
    if (activeView === 'buildingSelector') {
        return <BuildingSelectorView username={username} buildings={managedBuildings} onBuildingSelect={handleBuildingSelect} />;
    }
    
    if (activeView === 'buildingDashboard') {
        return <BuildingDashboardView buildingName={selectedBuilding} username={username} />;
    }

    // 파일 기반 뷰 또는 DB 비의존적 뷰를 먼저 렌더링합니다.
    if (activeView === 'masterDetail') return <MasterDetailView />;
    if (activeView === 'askAi') return <AskAiView />;
    if (activeView === 'htmlEditor') return <HtmlEditorView />;
    if (activeView === 'electricityMeter') return <ElectricityMeterView />;
    if (activeView === 'simpleTableView') return <SimpleTableView />;
    
    // DB 연결이 필요한 뷰들은 상태를 확인합니다.
    switch (dbState) {
        case 'loading':
            return (
                <div className="flex items-center justify-center h-full">
                    <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-500"></div>
                    <p className="ml-4 text-lg">데이터베이스 목록 로딩 중...</p>
                </div>
            );
        case 'error':
            return (
                <ConnectionError 
                  title="데이터베이스 연결 오류"
                  message={dbError}
                  onRetry={handleRetryDbLoad}
                />
            );
        case 'ready':
            if (activeView === 'databaseSchema') {
                switch (schemaState) {
                    case 'idle':
                    case 'loading':
                        return (
                            <div className="flex items-center justify-center h-full">
                                <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-500"></div>
                                <p className="ml-4 text-lg">데이터베이스 스키마 로딩 중...</p>
                            </div>
                        );
                    case 'ready':
                    case 'needs_setup':
                    case 'error': // DatabaseSchemaView가 자체적으로 오류/설정 필요 상태를 처리합니다.
                        return <DatabaseSchemaView initialSchema={schema} onSchemaChange={fetchSchema} onDatabaseCreated={handleDatabaseCreated} />;
                }
            }
            if (activeView === 'databaseSelector') {
                return (
                    <DatabaseSelectorView 
                      databases={allDatabases} 
                      currentDb={selectedDatabase} 
                      onDbChange={handleDatabaseChange}
                      error={dbError}
                      onRefresh={fetchDatabases}
                      onDatabaseCreated={handleDatabaseCreated}
                      onTablesCreated={handleTablesCreated}
                    />
                );
            }
            break;
    }
    return null; // Should not happen
  };
  
  if (!isLoggedIn) {
    return <Login onLoginSuccess={handleLoginSuccess} onGenericLoginSuccess={handleGenericLoginSuccess} />;
  }

  return (
    <>
      <div 
        className="flex h-screen bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-200 font-sans"
      >
        <aside 
          className={`flex-shrink-0 bg-white dark:bg-gray-800 shadow-lg transition-all duration-300 ease-in-out ${isSidebarExpanded ? 'w-64' : 'w-20'}`}
          onMouseEnter={() => setIsSidebarExpanded(true)}
          onMouseLeave={() => {
            setIsSidebarExpanded(false);
            setOpenSubmenus({});
          }}
        >
          <div 
            className="p-4 flex items-center space-x-3 border-b border-gray-200 dark:border-gray-700 h-16 cursor-pointer overflow-hidden"
            onClick={handleGoHome}
          >
            {/* FIX: Use LogoIcon as a component */}
            <LogoIcon />
            <h1 className={`text-xl font-bold text-gray-800 dark:text-white whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>오피스텔 관리</h1>
          </div>
          <nav className="mt-5 p-2 space-y-2">
            {/* 관리비 */}
            <div>
              <div className="flex items-center p-2 text-[15px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                {/* FIX: Use BuildingIcon as a component */}
                <BuildingIcon />
                <span className={`ml-3 whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>관리비</span>
              </div>
              <ul className="mt-1 space-y-1">
                 <li>
                  <a
                    href="#"
                    onClick={(e) => { e.preventDefault(); setActiveView('databaseSelector'); }}
                    className={`group flex items-center p-2 text-base font-normal text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 ${activeView === 'databaseSelector' ? 'bg-gray-100 dark:bg-gray-700' : ''}`}
                  >
                    <MysqlIcon />
                    <span className={`ml-3 flex-1 whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>데이터베이스 선택</span>
                  </a>
                </li>
                 <li>
                  <a 
                    href="#" 
                    onClick={(e) => { e.preventDefault(); setActiveView('masterDetail'); }}
                    className={`group flex items-center p-2 text-base font-normal text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 ${activeView === 'masterDetail' ? 'bg-gray-100 dark:bg-gray-700' : ''}`}
                  >
                    {/* FIX: Use BillingDetailsIcon as a component */}
                    <BillingDetailsIcon />
                    <span className={`ml-3 flex-1 whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>파일 데이터 분석</span>
                  </a>
                </li>
                <li>
                  <a
                    href="#"
                    onClick={(e) => { e.preventDefault(); setActiveView('simpleTableView'); }}
                    className={`group flex items-center p-2 text-base font-normal text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 ${activeView === 'simpleTableView' ? 'bg-gray-100 dark:bg-gray-700' : ''}`}
                  >
                    <UserGroupIcon />
                    <span className={`ml-3 flex-1 whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>사용자 데이터</span>
                  </a>
                </li>
                <li>
                  <a
                    href="#"
                    onClick={(e) => { e.preventDefault(); setActiveView('askAi'); }}
                    className={`group flex items-center p-2 text-base font-normal text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 ${activeView === 'askAi' ? 'bg-gray-100 dark:bg-gray-700' : ''}`}
                  >
                    {/* FIX: Use QuestionMarkCircleIcon as a component */}
                    <QuestionMarkCircleIcon />
                    <span className={`ml-3 flex-1 whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>AI에게 묻기</span>
                  </a>
                </li>
                 <li>
                  <a
                    href="#"
                    onClick={(e) => { e.preventDefault(); setActiveView('htmlEditor'); }}
                    className={`group flex items-center p-2 text-base font-normal text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 ${activeView === 'htmlEditor' ? 'bg-gray-100 dark:bg-gray-700' : ''}`}
                  >
                    <EditIcon className="w-6 h-6 text-gray-500 transition duration-75 dark:text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white" />
                    <span className={`ml-3 flex-1 whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>화면 만들기</span>
                  </a>
                </li>
                 <li>
                  <a 
                    href="#" 
                    onClick={(e) => { e.preventDefault(); setActiveView('databaseSchema'); }}
                    className={`group flex items-center p-2 text-base font-normal text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 ${activeView === 'databaseSchema' ? 'bg-gray-100 dark:bg-gray-700' : ''}`}
                  >
                    {/* FIX: Use SchemaIcon as a component */}
                    <SchemaIcon />
                    <span className={`ml-3 flex-1 whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>데이터베이스 관리</span>
                  </a>
                </li>
              </ul>
            </div>
            
            {/* 사용량 */}
            <div>
              <div 
                className="flex items-center justify-between p-2 text-[15px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md"
                onClick={() => toggleSubmenu('usage')}
              >
                <div className="flex items-center">
                  {/* FIX: Use UsageIcon as a component */}
                  <UsageIcon />
                  <span className={`ml-3 whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>사용량</span>
                </div>
                <ChevronDownIcon className={`w-4 h-4 transition-all duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'} ${openSubmenus['usage'] ? 'rotate-180' : ''}`} />
              </div>
               {isSidebarExpanded && (
                <ul className={`mt-1 space-y-1 overflow-hidden transition-all duration-300 ease-in-out ${openSubmenus['usage'] ? 'max-h-96' : 'max-h-0'}`}>
                  {usageMenuItems.map(item => (
                     <li key={item.label}>
                       <a
                         href="#"
                         onClick={(e) => {
                           e.preventDefault();
                           if (item.view) {
                             setActiveView(item.view);
                           }
                         }}
                         className={`group flex items-center p-2 pl-11 text-base font-normal rounded-lg ${
                           !item.view
                             ? 'text-gray-400 dark:text-gray-500 cursor-not-allowed'
                             : `text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 ${activeView === item.view ? 'bg-gray-100 dark:bg-gray-700' : ''}`
                         }`}
                         aria-disabled={!item.view}
                       >
                         <span className="flex-1 whitespace-nowrap">{item.label}</span>
                         {!item.view && <span className="text-xs text-gray-400 dark:text-gray-500 ml-2">(예정)</span>}
                       </a>
                     </li>
                  ))}
                </ul>
              )}
            </div>
            
            {/* 고지 */}
            <div>
              <div 
                className="flex items-center justify-between p-2 text-[15px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md"
                onClick={() => toggleSubmenu('notification')}
              >
                <div className="flex items-center">
                  {/* FIX: Use NotificationIcon as a component */}
                  <NotificationIcon />
                  <span className={`ml-3 whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>고지</span>
                </div>
                <ChevronDownIcon className={`w-4 h-4 transition-all duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'} ${openSubmenus['notification'] ? 'rotate-180' : ''}`} />
              </div>
               {isSidebarExpanded && (
                <ul className={`mt-1 space-y-1 overflow-hidden transition-all duration-300 ease-in-out ${openSubmenus['notification'] ? 'max-h-96' : 'max-h-0'}`}>
                  {['기초정보', '고지서 만들기', '고지 조회', '고지 수정'].map(item => <li key={item}><a href="#" onClick={(e) => e.preventDefault()} className="group flex items-center p-2 pl-11 text-base font-normal text-gray-400 dark:text-gray-500 cursor-not-allowed"><span className="flex-1 whitespace-nowrap">{item}</span></a></li>)}
                </ul>
              )}
            </div>
            
            {/* 수납 */}
            <div>
              <div 
                className="flex items-center justify-between p-2 text-[15px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md"
                onClick={() => toggleSubmenu('receivables')}
              >
                <div className="flex items-center">
                  {/* FIX: Use ReceivablesIcon as a component */}
                  <ReceivablesIcon />
                  <span className={`ml-3 whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>수납</span>
                </div>
                 <ChevronDownIcon className={`w-4 h-4 transition-all duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'} ${openSubmenus['receivables'] ? 'rotate-180' : ''}`} />
              </div>
               {isSidebarExpanded && (
                <ul className={`mt-1 space-y-1 overflow-hidden transition-all duration-300 ease-in-out ${openSubmenus['receivables'] ? 'max-h-96' : 'max-h-0'}`}>
                  {['기초정보', '수납등록', '수납조회', '미납조회'].map(item => <li key={item}><a href="#" onClick={(e) => e.preventDefault()} className="group flex items-center p-2 pl-11 text-base font-normal text-gray-400 dark:text-gray-500 cursor-not-allowed"><span className="flex-1 whitespace-nowrap">{item}</span></a></li>)}
                </ul>
              )}
            </div>
            
            {/* 회계 */}
            <div>
              <div 
                className="flex items-center justify-between p-2 text-[15px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md"
                onClick={() => toggleSubmenu('accounting')}
              >
                <div className="flex items-center">
                  {/* FIX: Use AccountingIcon as a component */}
                  <AccountingIcon />
                  <span className={`ml-3 whitespace-nowrap transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'}`}>회계</span>
                </div>
                <ChevronDownIcon className={`w-4 h-4 transition-all duration-200 ${isSidebarExpanded ? 'opacity-100' : 'opacity-0'} ${openSubmenus['accounting'] ? 'rotate-180' : ''}`} />
              </div>
              {isSidebarExpanded && (
                <ul className={`mt-1 space-y-1 overflow-hidden transition-all duration-300 ease-in-out ${openSubmenus['accounting'] ? 'max-h-96' : 'max-h-0'}`}>
                  {['기초정보', '수입등록', '지출등록', '결산보고서'].map(item => <li key={item}><a href="#" onClick={(e) => e.preventDefault()} className="group flex items-center p-2 pl-11 text-base font-normal text-gray-400 dark:text-gray-500 cursor-not-allowed"><span className="flex-1 whitespace-nowrap">{item}</span></a></li>)}
                </ul>
              )}
            </div>
          </nav>
        </aside>

        <div className="flex-1 flex flex-col overflow-hidden">
          <header className="bg-white dark:bg-gray-800 shadow-md p-4 flex items-center justify-between h-16 flex-shrink-0">
              <span className="text-sm font-medium">환영합니다, {username}님!</span>
              <a 
                  href="https://github.com/google/genai-js" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="text-sm text-blue-500 hover:underline"
              >
                
              </a>
          </header>
        
          <main className="flex-1 overflow-y-auto p-4 md:p-8">
              {renderContent()}
          </main>
        </div>
      </div>
    </>
  );
}