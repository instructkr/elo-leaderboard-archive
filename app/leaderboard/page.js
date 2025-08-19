'use client'
import { useState, useEffect } from 'react';
import axios from 'axios';

export default function Home() {
    const [eloRanking, setEloRanking] = useState([]);

    useEffect(() => {
        const fetchEloRanking = async () => {
            try {
                const res = await axios.get(`/api/eloRanking`);
                setEloRanking(res.data);
            } catch (error) {
                console.error('Error in fetching elo ranking:', error);
            }
        };
        fetchEloRanking();
    }, []);

    return (
        <>
            {/* Top Nav */}
            <header>
                <div className="grid grid-cols-1 sm:flex sm:grid-cols-2 sm:justify-between items-center py-4 px-8">
                    <div className="flex flex-row items-center">
                        <img src="/logo_text.svg" className="h-8 w-20 sm:w-28" />
                        <div className="text-md sm:text-xl font-thin ml-2">- ELO 랭킹</div>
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
                <div className='flex mb-4 px-5 py-3 bg-[#1b1d24] text-xs sm:text-sm items-center'>
                    <div className='font-bold'>안내</div>
                    <hr className='h-3 border mx-2'></hr>
                    <div>승률 히트맵은 데이터가 축적 된 후 제공 될 예정입니다.</div>
                </div>
                <div className="bg-[#1b1d24] px-5 py-3">
                    <div className="text-white text-lg font-bold">ELO 랭킹</div>
                    <hr className='my-2' />
                    <table className="table-auto w-full text-white text-xs sm:text-sm">
                        <thead>
                            <tr>
                                <th className="w-16 py-2">랭킹</th>
                                <th className="px-4 py-2">모델 이름</th>
                                <th className="w-1/6 px-4 py-2 text-center">챗 횟수</th>
                                <th className="w-1/6 px-4 py-2 text-center">승률(%)</th>
                                <th className="w-1/6 py-2 text-center">ELO</th>
                            </tr>
                        </thead>
                        <tbody>
                            {eloRanking.map((model) => (
                                <tr key={model.modelName}>
                                    <td className="py-2 text-[#E0A671] text-center ">{model.modelRank}</td>
                                    <td className="px-4 py-2 underline"><a href={model.modelUrl} target='_blank'>
                                        <div>
                                            {model.modelName}
                                        </div>
                                    </a></td>
                                    <td className="px-4 py-2 text-center">{model.modelMatches}</td>
                                    <td className="px-4 py-2 text-center">{((model.modelWin * 100) / (model.modelWin + model.modelLose)).toFixed(2)}%</td>
                                    <td className="py-2 text-center">{model.modelElo}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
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