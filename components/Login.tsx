import React, { useState, useEffect } from 'react';
import {
    UserIcon, LockIcon, AiLogoIcon, CalendarIcon, PieChartIcon,
    BankIcon, SmartphoneIcon, VoteIcon, CarIcon, GearIcon, DocumentIcon, EyeIcon, EyeSlashIcon
} from '../constants';
import { loginUser, getApiErrorMessage, API_BASE_URL } from '../services/apiService';


interface LoginProps {
  onLoginSuccess: (username: string) => void;
  onGenericLoginSuccess: (username: string, buildings: string[]) => void;
}

export default function Login({ onLoginSuccess, onGenericLoginSuccess }: LoginProps) {
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [saveId, setSaveId] = useState(false);
  const [savePassword, setSavePassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [environment, setEnvironment] = useState('');
  const [isConfirmModalOpen, setConfirmModalOpen] = useState(false);


  useEffect(() => {
    // 실행 환경을 확인하여 화면에 표시합니다.
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local')) {
        setEnvironment('개발 (Development)');
    } else {
        setEnvironment('배포 (Production)');
    }

    const savedUserId = localStorage.getItem('savedUserId');
    if (savedUserId) {
      setId(savedUserId);
      setSaveId(true);
    }
    const savedUserPassword = localStorage.getItem('savedUserPassword');
    if (savedUserPassword) {
      setPassword(savedUserPassword);
      setSavePassword(true);
    }
  }, []);

  const proceedWithLogin = async () => {
    setIsLoading(true);

    const handleSuccessfulLogin = () => {
        if (saveId) {
            localStorage.setItem('savedUserId', id);
        } else {
            localStorage.removeItem('savedUserId');
        }
        if (savePassword) {
            localStorage.setItem('savedUserPassword', password);
        } else {
            localStorage.removeItem('savedUserPassword');
        }
    };

    try {
        if (id === 'admin' && password === 'admin') {
            // Simulate network delay for admin login
            setTimeout(() => {
                handleSuccessfulLogin();
                onLoginSuccess('관리자');
            }, 500);
        } else {
            const { buildings } = await loginUser(id, password);
            handleSuccessfulLogin();
            onGenericLoginSuccess(id, buildings);
        }
    } catch (err) {
        setError(getApiErrorMessage(err));
        setIsLoading(false);
    }
  };
  
  const handleLoginRequest = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!id.trim() || !password.trim()) {
      setError('로그인 할 아이디와 비밀번호를 입력하세요.');
      return;
    }
    
    setConfirmModalOpen(true);
  };

  const handleConfirmLogin = () => {
      setConfirmModalOpen(false);
      proceedWithLogin();
  };

  const handleCancelLogin = () => {
      setConfirmModalOpen(false);
  };

  const ConfirmLoginModal = () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50 transition-opacity" aria-modal="true" role="dialog">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full m-4">
            <div className="p-5 border-b dark:border-gray-700">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">로그인 확인</h3>
            </div>
            <div className="p-5">
                <p className="text-gray-700 dark:text-gray-300">백엔드에 다음 주소로 로그인 요청을 보냅니다. 계속하시겠습니까?</p>
                <p className="mt-2 p-2 bg-gray-100 dark:bg-gray-700 rounded-md text-sm font-mono break-all">{`${API_BASE_URL}auth/login`}</p>
            </div>
            <div className="p-4 flex justify-end gap-3 bg-gray-50 dark:bg-gray-700/50 rounded-b-lg">
                <button onClick={handleCancelLogin} className="px-4 py-2 bg-white dark:bg-gray-600 rounded-md border border-gray-300 dark:border-gray-500 hover:bg-gray-50 dark:hover:bg-gray-500 text-sm font-medium">
                    취소
                </button>
                <button onClick={handleConfirmLogin} className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium">
                    확인
                </button>
            </div>
        </div>
    </div>
  );

  const features = [
    { icon: <CalendarIcon />, text: '기간관리업무' },
    { icon: <PieChartIcon />, text: '수익사업회계업무' },
    { icon: <BankIcon />, text: '은행계좌관리업무' },
    { icon: <SmartphoneIcon />, text: '스마트고지서발송업무' },
    { icon: <VoteIcon />, text: '전자투표 및 전자설문조사' },
    { icon: <CarIcon />, text: '단지 차량관리업무' },
    { icon: <GearIcon />, text: '장기수선계획 및 하자보수' },
    { icon: <DocumentIcon />, text: '단지관리법령 및 신고서식' },
  ];

  return (
    <>
      {isConfirmModalOpen && <ConfirmLoginModal />}
      <div className="flex flex-col lg:flex-row h-screen w-screen bg-white font-sans overflow-y-auto lg:overflow-hidden">
        {/* Left Panel (Feature description) */}
        <div className="w-full lg:w-3/5 p-8 flex flex-col justify-center order-2 lg:order-1">
          <div className="max-w-xl mx-auto">
            <h1 className="text-xl font-bold text-gray-800 mb-4">
              <span className="text-red-600">AI</span> 건물관리
            </h1>
            <h2 className="text-3xl font-extrabold text-gray-900 leading-tight">
              <span className="text-red-600">AI</span>로 건물을 관리해 보세요.
            </h2>
            <h3 className="text-3xl font-extrabold text-blue-600 mt-2">
              건물관리가 편해져요.
            </h3>
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
              {features.map((feature, index) => (
                <div key={index} className="flex items-center">
                  <div className="text-blue-500">{feature.icon}</div>
                  <span className="ml-3 text-gray-700">{feature.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Panel (Login Form) */}
        <div className="w-full lg:w-2/5 flex items-center justify-center relative overflow-hidden bg-[#25a2e0] order-1 lg:order-2 py-12 lg:py-0">
            <div className="login-shape hidden lg:block"></div>
            <div className="w-full max-w-xs z-10">
              <form onSubmit={handleLoginRequest} className="bg-transparent p-8 rounded-lg space-y-5">
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <UserIcon className="h-5 w-5 text-gray-100" />
                  </div>
                  <input
                    type="text"
                    placeholder="아이디"
                    value={id}
                    onChange={(e) => setId(e.target.value)}
                    className="w-full bg-blue-400/50 text-white placeholder-gray-200 border-none rounded-md py-2.5 pl-10 pr-4 focus:ring-2 focus:ring-white focus:outline-none"
                    aria-label="아이디"
                  />
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <LockIcon className="h-5 w-5 text-gray-100" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="비밀번호"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-blue-400/50 text-white placeholder-gray-200 border-none rounded-md py-2.5 pl-10 pr-10 focus:ring-2 focus:ring-white focus:outline-none"
                    aria-label="비밀번호"
                  />
                   <button
                      type="button"
                      className="absolute inset-y-0 right-0 pr-3 flex items-center"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
                  >
                      {showPassword ? (
                          <EyeSlashIcon className="h-5 w-5 text-gray-100" />
                      ) : (
                          <EyeIcon className="h-5 w-5 text-gray-100" />
                      )}
                  </button>
                </div>
                {error && <p className="text-sm text-yellow-300 text-center">{error}</p>}
                <div className="flex items-center justify-start gap-4 text-sm">
                  <label className="flex items-center text-gray-100">
                    <input
                      type="checkbox"
                      checked={saveId}
                      onChange={(e) => setSaveId(e.target.checked)}
                      className="h-4 w-4 rounded text-blue-800 bg-blue-400/50 border-none focus:ring-white"
                    />
                    <span className="ml-2">아이디 저장</span>
                  </label>
                   <label className="flex items-center text-gray-100">
                    <input
                      type="checkbox"
                      checked={savePassword}
                      onChange={(e) => setSavePassword(e.target.checked)}
                      className="h-4 w-4 rounded text-blue-800 bg-blue-400/50 border-none focus:ring-white"
                    />
                    <span className="ml-2">암호 저장</span>
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-blue-700 text-white font-bold py-2.5 rounded-md hover:bg-blue-800 transition-colors disabled:bg-blue-400"
                >
                  {isLoading ? '로그인 중...' : '로그인'}
                </button>
                 <div className="text-center text-sm">
                  <a href="#" className="font-medium text-gray-100 hover:text-white">아이디찾기</a>
                  <span className="text-gray-200 mx-2">|</span>
                  <a href="#" className="font-medium text-gray-100 hover:text-white">비밀번호찾기</a>
                </div>
                 <div className="text-center text-xs text-gray-200 mt-4">
                  <p>실행 환경: {environment}</p>
                  <p>API Endpoint: {API_BASE_URL}</p>
                </div>
              </form>
               <button className="mt-8 w-full flex items-center justify-between bg-gray-700/50 text-white py-3 px-4 rounded-md hover:bg-gray-700/70 transition-colors">
                  <div className="flex items-center">
                      <AiLogoIcon className="w-6 h-6" />
                      <span className="ml-3 font-semibold">업무일지로 바로가기</span>
                  </div>
                  <span>&gt;</span>
              </button>
            </div>
        </div>
      </div>
    </>
  );
}