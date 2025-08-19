'use client'
import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import Markdown from 'react-markdown'

export default function Home() {
  const [userInput, setUserInput] = useState('');
  const [modelAResponses, setModelAResponses] = useState('');
  const [modelBResponses, setModelBResponses] = useState('');
  const [responseId, setResponseId] = useState(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isEvaluated, setIsEvaluated] = useState(false);
  const [modelInfo, setModelInfo] = useState([]);

  const [stats, setStats] = useState({ logsCount: 0, modelsCount: 0 });
  useEffect(() => {
    const checkCompletion = async () => {
      if (responseId) {
        try {
          const res = await axios.get(`/api/arenaCompletion?responseId=${responseId}`);
          const { modelOneDelta, modelTwoDelta, status } = res.data;

          setModelAResponses(prev => prev + modelOneDelta.replace(/\n/g, '  \n'));
          setModelBResponses(prev => prev + modelTwoDelta.replace(/\n/g, '  \n'));
          if (status === 'COMPLETED') {
            setIsCompleted(true);
          } else {
            // 요청 후 200ms 기다린 후 다시 함수를 실행합니다.
            setTimeout(checkCompletion, 200);
          }
        } catch (error) {
          setModelAResponses('모델 A의 응답을 가져오는 중 오류가 발생했습니다.');
          setModelBResponses('모델 B의 응답을 가져오는 중 오류가 발생했습니다.');
          console.error('Error in getting model response:', error);
        }
      }
    };

    if (!isCompleted && !isEvaluated) {
      checkCompletion(); // 최초 호출
    } else {
      setIsSending(false);
    }
  }, [responseId, isCompleted]);

  // stats
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await axios.get('/api/stats');
        setStats(res.data);
      } catch (error) {
        console.error('Error in fetching stats:', error);
      }
    };
    fetchStats();
  }, []);

  const handleSendClick = async () => {
    if (isSending) {
      return
    } else {
      setIsSending(true);
      setModelAResponses('');
      setModelBResponses('');
      setResponseId(null);
      setIsCompleted(false);
      setIsEvaluated(false);
      try {
        const res = await axios.post('/api/arenaCompletion', { modelContext: userInput });
        setResponseId(res.data.responseId);
        setIsCompleted(false);
      } catch (error) {
        if (error.response.data.message == "Too Long Input") {
          // 500자 이상 차단
          setModelAResponses('질문이 너무 길어 요청이 불가능합니다. (500자 초과)');
          setModelBResponses('질문이 너무 길어 요청이 불가능합니다. (500자 초과)');
        } else {
          setModelAResponses('요청 도중 알 수 없는 오류가 발생했습니다.');
          setModelBResponses('요청 도중 알 수 없는 오류가 발생했습니다.');
        }

        setIsSending(false);
        setIsCompleted(true);

        console.error('Error in sending user input:', error);
      }
    }
  };

  const submitEvaluation = async (index) => {
    try {
      const res = await axios.post('/api/arenaCompletion', { index: index, responseId: responseId });
      setIsCompleted(false);
      setIsEvaluated(true);
      setModelInfo(res.data.models)
    } catch (error) {
      console.error('Error in submitting ELO evaluation:', error);
    }
  };

  return (
    <>
      {/* Top Nav */}
      <header>
        <div className="grid grid-cols-1 sm:flex sm:grid-cols-2 sm:justify-between items-center py-4 px-8">
          <div className="flex flex-row items-center">
            <img src="/logo_text.svg" className="h-8 w-20 sm:w-28" />
            <div className="text-md sm:text-xl font-thin ml-2">- 챗봇 아레나</div>
          </div>
          <div className="flex flex-row items-center gap-2 mt-4 sm:mt-0">
            <a href='/' className="text-xs sm:text-sm hover:cursor-pointer hover:bg-white hover:bg-opacity-10 duration-300 px-3 py-2 rounded-lg">챗봇 아레나</a>
            <a href='/leaderboard' className="text-xs sm:text-sm hover:cursor-pointer hover:bg-white hover:bg-opacity-10 duration-300 px-3 py-2 rounded-lg">ELO 랭킹</a>
            <a href='https://discord.gg/WB5knuzGq8' target='_blank' className="text-xs sm:text-sm hover:cursor-pointer hover:bg-white hover:bg-opacity-10 duration-300 px-3 py-2 rounded-lg">커뮤니티 & 모델 등록</a>
          </div>
        </div>
      </header>
      {/* Main */}
      <main className='px-4'>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex-1 bg-[#1b1d24] p-2">
            <div className="text-white text-sm mb-2">모델 A</div>
            <div className="h-64 sm:h-96 bg-[#0d0c11] overflow-y-auto p-3">
              <Markdown className='text-sm'>{modelAResponses}</Markdown>
              {/* <div className='text-sm' dangerouslySetInnerHTML={{ __html: modelAResponses }}></div> */}
            </div>
          </div>
          <div className="flex-1 bg-[#1b1d24] p-2">
            <div className="text-white text-sm mb-2">모델 B</div>
            <div className="h-64 sm:h-96 bg-[#0d0c11] overflow-y-auto p-3">
              <Markdown className='text-sm'>{modelBResponses}</Markdown>
              {/* <div className='text-sm' dangerouslySetInnerHTML={{ __html: modelBResponses }}></div> */}
            </div>
          </div>
        </div>
        <div className="flex gap-2 mt-3">
          <input
            type="text"
            placeholder="질문을 입력해주세요. 입출력 토큰은 최대 2000입니다."
            className="flex-1 px-4 py-2 bg-[#1b1d24] text-white outline-none"
            value={userInput}
            onChange={(e) => setUserInput(e.target.value)}
          />
          <button
            className={`h-10 w-20 border-[#E0A671] border px-3 hover:bg-white hover:bg-opacity-10 text-[#E0A671] font-bold duration-300 ${isSending ? 'cursor-not-allowed' : ''}`}
            onClick={handleSendClick}
            disabled={isSending}
          >
            {isSending ? '생성중' : '보내기'}
          </button>
        </div>
        {/* ELO Evaluation */}
        {isCompleted && <div className='mt-3'>
          <div className='text-xs italic text-gray-500'>평가 내역은 익명으로 수집되며 공개 될 수 있습니다.</div>
          <div className='text-sm font-bold'>모델을 평가해주세요. 평가 후 모델 정보가 공개됩니다.</div>
          <div className='grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4'>
            <button
              className={`h-10 border-[#E0A671] border px-3 hover:bg-white hover:bg-opacity-10 text-[#E0A671] font-bold duration-300`}
              onClick={() => submitEvaluation(0)}
            >
              모델 A 👍
            </button>
            <button
              className={`h-10 border-[#E0A671] border px-3 hover:bg-white hover:bg-opacity-10 text-[#E0A671] font-bold duration-300`}
              onClick={() => submitEvaluation(1)}
            >
              모델 B 👍
            </button>
            <button
              className={`h-10 border-[#E0A671] border px-3 hover:bg-white hover:bg-opacity-10 text-[#E0A671] font-bold duration-300`}
              onClick={() => submitEvaluation(-1)}
            >
              동점
            </button>
          </div>
        </div>}

        {isEvaluated && <div className='mt-4'>
          <div className='text-sm font-bold'>평가가 제출 되었습니다. 모델 정보는 다음과 같습니다.</div>
          <div>모델 A - {modelInfo[0]}</div>
          <div>모델 B - {modelInfo[1]}</div>
        </div>}
        {/* Info */}
        <div>
          <div className=" text-white text-center py-4 mt-12">
            <div className="text-sm">현재까지 총 {stats.logsCount}개의 채팅을 처리하였고, {stats.modelsCount}개의 모델이 등록되어 있어요.</div>
          </div>

        </div>
      </main>

      {/* Footer */}
      <footer className="bg-[#1b1d24] text-white text-center py-4 mt-12">
        <div className="text-sm">© 2024, 챗봇 아레나</div>
        <div className="text-xs">Made with ❤️ by <a href="https://instruct.kr" target='_blank' className="hover:underline">instruct.kr</a></div>
      </footer>
    </>
  );
}