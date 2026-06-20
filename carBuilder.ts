import React, { useState, useEffect, useRef } from "react";
import { CarConfig, Player, RoomInfo } from "./types";
import { TRACKS } from "./tracks";
import CarGarage from "./components/CarGarage";
import LobbyList from "./components/LobbyList";
import GameCanvas from "./components/GameCanvas";
import { Award, Gauge, Share2, Info, Users, Play, RefreshCw, Car, Download } from "lucide-react";
import { unlockAchievement, loadAchievements } from "./utils/achievementSystem";
import { AchievementDashboard, AchievementToastManager } from "./components/AchievementSystems";
import { audioSystem } from "./utils/audioSystem";

export default function App() {
  // Global States
  const [screen, setScreen] = useState<'landing' | 'garage' | 'lobby' | 'race' | 'achievements'>('landing');
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  
  // Single Player Practice configuration states
  const [showPracticeSetup, setShowPracticeSetup] = useState(false);
  const [practiceTrackId, setPracticeTrackId] = useState("neon-grid");
  const [practiceBotCount, setPracticeBotCount] = useState(3);
  const [practiceDifficulty, setPracticeDifficulty] = useState<'easy' | 'normal' | 'hard'>('normal');

  // PWA (Progressive Web App) states
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isAppInstalled, setIsAppInstalled] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsAppInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Initial check for standalone mode
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone) {
      setIsAppInstalled(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const [playerName, setPlayerName] = useState(() => {
    return localStorage.getItem("giga_racer_player_name") || "";
  });
  const [carConfig, setCarConfig] = useState<CarConfig>(() => {
    try {
      const saved = localStorage.getItem("giga_racer_car_config");
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      paint: "#ff3366",
      wheelType: "sport",
      spoilerType: "none",
      bodyStyle: "coupe",
      engineLevel: 1,
      weightLevel: 3,
      gripLevel: 3,
    };
  });

  const handleScreenChange = (nextScreen: typeof screen) => {
    audioSystem.playClick("medium");
    setScreen(nextScreen);
  };

  // Sync to localStorage on change
  useEffect(() => {
    localStorage.setItem("giga_racer_player_name", playerName);
  }, [playerName]);

  useEffect(() => {
    localStorage.setItem("giga_racer_car_config", JSON.stringify(carConfig));
  }, [carConfig]);

  // Dynamic achievements progress tracking
  const [achStats, setAchStats] = useState({ unlocked: 0, total: 8 });

  useEffect(() => {
    // Check if audio context was already running or has been authorized earlier
    if (audioSystem.isUnlocked()) {
      setAudioUnlocked(true);
    }

    const list = loadAchievements();
    setAchStats({
      unlocked: list.filter((x) => x.unlocked).length,
      total: list.length
    });

    const handleUnlockEvent = () => {
      const updatedList = loadAchievements();
      setAchStats({
        unlocked: updatedList.filter((x) => x.unlocked).length,
        total: updatedList.length
      });
    };

    window.addEventListener("achievement-unlocked", handleUnlockEvent);
    return () => {
      window.removeEventListener("achievement-unlocked", handleUnlockEvent);
    };
  }, []);

  // Networking Socket States
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [currentRoom, setCurrentRoom] = useState<{
    id: string;
    state: 'lobby' | 'countdown' | 'racing' | 'finished';
    players: Record<string, Player>;
  } | null>(null);
  
  const [playerId, setPlayerId] = useState("");
  const [myReadyState, setMyReadyState] = useState(false);
  const [activeTrackId, setActiveTrackId] = useState("neon-grid");
  const [connStatus, setConnStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');

  // Generate random default name on load
  useEffect(() => {
    const rId = Math.floor(Math.random() * 900) + 100;
    setPlayerName(`極速賽客_${rId}`);
  }, []);

  // Initialize and handle WebSocket lifecycle
  const connectToServer = (): Promise<WebSocket> => {
    return new Promise((resolve, reject) => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        resolve(socket);
        return;
      }

      setConnStatus('connecting');
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${protocol}//${window.location.host}`;
      console.log("Connecting multiplayer socket server standard at", wsUrl);

      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        setConnStatus('connected');
        setSocket(ws);
        
        // Immediately fetch rooms
        ws.send(JSON.stringify({ type: "get-rooms" }));
        resolve(ws);
      };

      ws.onmessage = (e) => {
        try {
          const action = JSON.parse(e.data);
          const { type, payload } = action;

          switch (type) {
            case "rooms-list": {
              setRooms(payload);
              break;
            }
            case "joined-successfully": {
              const { playerId: assignedId, roomState } = payload;
              setPlayerId(assignedId);
              setCurrentRoom(roomState);
              setActiveTrackId(roomState.trackId);
              setMyReadyState(false); // Reset state when joining a new room
              handleScreenChange('lobby');
              unlockAchievement("first_lobby");
              break;
            }
            case "player-joined": {
              setCurrentRoom((prev) => {
                if (!prev) return null;
                return {
                  ...prev,
                  players: {
                    ...prev.players,
                    [payload.id]: payload
                  }
                };
              });
              break;
            }
            case "player-left": {
              const { playerId: leavingId } = payload;
              setCurrentRoom((prev) => {
                if (!prev) return null;
                const nextPlayers = { ...prev.players };
                delete nextPlayers[leavingId];
                return {
                  ...prev,
                  players: nextPlayers
                };
              });
              break;
            }
            case "player-ready-updated": {
              const { playerId: rPlayerId, isReady: isR } = payload;
              setCurrentRoom((prev) => {
                if (!prev) return null;
                const targetPlayer = prev.players[rPlayerId];
                if (!targetPlayer) return prev;
                return {
                  ...prev,
                  players: {
                    ...prev.players,
                    [rPlayerId]: {
                      ...targetPlayer,
                      isReady: isR
                    }
                  }
                };
              });
              break;
            }
            case "player-car-updated": {
              const { playerId: updatedPlayerId, carConfig: nextConf } = payload;
              setCurrentRoom((prev) => {
                if (!prev) return null;
                const targetPlayer = prev.players[updatedPlayerId];
                if (!targetPlayer) return prev;
                return {
                  ...prev,
                  players: {
                    ...prev.players,
                    [updatedPlayerId]: {
                      ...targetPlayer,
                      carConfig: nextConf
                    }
                  }
                };
              });
              break;
            }
            case "countdown-start": {
              setCurrentRoom((prev) => {
                if (!prev) return null;
                return { ...prev, state: 'countdown' };
              });
              handleScreenChange('race');
              break;
            }
            case "race-start": {
              setCurrentRoom((prev) => {
                if (!prev) return null;
                return { ...prev, state: 'racing' };
              });
              break;
            }
            case "race-over": {
              setCurrentRoom((prev) => {
                if (!prev) return null;
                return { ...prev, state: 'finished' };
              });
              break;
            }
          }
        } catch (error) {
          console.error("Networking state modification trigger error", error);
        }
      };

      ws.onclose = () => {
        setConnStatus('disconnected');
        setSocket(null);
        setCurrentRoom(null);
      };

      ws.onerror = (err) => {
        console.error("WebSocket standard transmission failure", err);
        setConnStatus('disconnected');
        reject(err);
      };
    });
  };

  // Helper connection actions
  const fetchLobbiesList = () => {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "get-rooms" }));
    } else {
      connectToServer();
    }
  };

  const handleJoinOrCreateRoom = async (roomId: string, trackId: string) => {
    try {
      const activeWs = await connectToServer();
      activeWs.send(JSON.stringify({
        type: "join-room",
        payload: {
          roomId: roomId.trim().toUpperCase() || "MEGACITY",
          name: playerName,
          carConfig,
          trackId
        }
      }));
    } catch (e) {
      alert("連線多人伺服器失敗，請檢查網路！");
    }
  };

  const handleToggleReady = () => {
    if (!socket || !currentRoom) return;
    const nextState = !myReadyState;
    setMyReadyState(nextState);
    socket.send(JSON.stringify({
      type: "ready-state",
      payload: { isReady: nextState }
    }));
  };

  const handleLeaveRoom = () => {
    if (socket) {
      try {
        socket.send(JSON.stringify({ type: "leave" }));
      } catch (e) {}
    }
    setCurrentRoom(null);
    setMyReadyState(false);
    handleScreenChange('landing');
    if (socket) {
      fetchLobbiesList();
    }
  };

  const startPracticeRace = () => {
    setShowPracticeSetup(false);
    audioSystem.playClick("high");

    const practicePlayers: Record<string, Player> = {
      "local-player": {
        id: "local-player",
        name: playerName.trim() || "玩家本尊",
        carConfig: carConfig,
        x: 0,
        y: 0.5,
        z: 0,
        ry: 0,
        speed: 0,
        steering: 0,
        lap: 1,
        progress: 0,
        bestTime: 0,
        isReady: true
      }
    };

    const aiNames = [
      "🤖 閃電 AI 奧瑞",
      "🤖 極速 AI 艾莉",
      "🤖 幻影 AI 西恩",
      "🤖 鋼鐵 AI 馬克"
    ];
    const aiPaints = ["#ef4444", "#3b82f6", "#10b981", "#ec4899"];
    const aiBodies = ["f1", "muscle", "coupe"] as const;

    for (let i = 0; i < practiceBotCount; i++) {
      const botId = `ai-bot-${i + 1}`;
      practicePlayers[botId] = {
        id: botId,
        name: aiNames[i % aiNames.length],
        carConfig: {
          paint: aiPaints[i % aiPaints.length],
          wheelType: i % 2 === 0 ? "sport" : "retro",
          spoilerType: i % 3 === 0 ? "super" : i % 3 === 1 ? "sport" : "none",
          bodyStyle: aiBodies[i % aiBodies.length],
          engineLevel: practiceDifficulty === 'easy' ? 1 : practiceDifficulty === 'normal' ? 2 : 3,
          weightLevel: 3,
          gripLevel: 3
        },
        x: 0,
        y: 0.5,
        z: 0,
        ry: 0,
        speed: 0,
        steering: 0,
        lap: 1,
        progress: 0,
        bestTime: 0,
        isReady: true
      };
    }

    setPlayerId("local-player");
    setActiveTrackId(practiceTrackId);
    
    setCurrentRoom({
      id: "PRACTICE",
      state: 'countdown',
      players: practicePlayers
    });

    handleScreenChange('race');
  };

  const startEngineAndUnlockAudio = () => {
    audioSystem.init();
    setAudioUnlocked(true);
  };

  if (!audioUnlocked) {
    return (
      <div className="flex flex-col h-screen w-screen bg-slate-950 items-center justify-center p-6 text-white relative select-none">
        {/* Futuristic race background aesthetics */}
        <div className="absolute top-[15%] left-[10%] w-96 h-96 bg-red-600/15 rounded-full filter blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[15%] right-[10%] w-96 h-96 bg-cyan-500/10 rounded-full filter blur-[120px] pointer-events-none" />
        
        {/* Racing Grid Accents */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-30 pointer-events-none" />

        <div className="max-w-md w-full bg-slate-900 border-2 border-slate-800 rounded-[32px] p-8 text-center shadow-2xl relative z-10">
          <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-red-600/15 border border-red-500/30 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest text-red-500 font-mono shadow-md">
            PILOT COCKPIT SECURE
          </div>

          <div className="w-16 h-16 bg-red-500/10 border border-red-500/20 rounded-2xl mx-auto flex items-center justify-center shadow-lg shadow-red-500/10 mb-6 mt-2">
            <Gauge className="w-9 h-9 text-red-500 animate-pulse" />
          </div>

          <h1 className="text-xl font-black uppercase tracking-wider text-slate-100">
            TURBO RACER 3D AUDIO LOCK
          </h1>
          <p className="text-xs text-slate-400 mt-2.5 max-w-sm mx-auto leading-relaxed">
            為遵守主流瀏覽器的媒體播放限制，請點擊下方紅色「引擎啟動器」以發動賽車並載入 Web Audio 擬真混音器。
          </p>

          {/* Core circular ignition trigger */}
          <div className="my-8 flex justify-center">
            <button
              onClick={startEngineAndUnlockAudio}
              id="audio-start-button"
              className="w-28 h-28 bg-gradient-to-tr from-red-600 to-red-500 hover:from-red-500 hover:to-orange-500 text-white rounded-full font-sans font-black text-xs uppercase tracking-widest cursor-pointer shadow-[0_0_40px_rgba(239,68,68,0.45)] border-[5px] border-slate-950 flex flex-col items-center justify-center relative group active:scale-95 transition-all"
            >
              <div className="absolute inset-0 bg-red-400/20 rounded-full animate-ping pointer-events-none group-hover:animate-none opacity-40" />
              <div className="absolute -inset-2.5 border border-red-500/30 rounded-full pointer-events-none" />
              <span className="text-[13px] tracking-widest block font-sans">IGNITE</span>
              <span className="text-[8px] text-red-200 mt-1 block tracking-wider font-mono">PUSH START</span>
            </button>
          </div>

          <div className="space-y-2.5 max-w-xs mx-auto border-t border-slate-800/80 pt-6">
            <div className="flex items-center space-x-2.5 text-left text-[11px] text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 flex-shrink-0" />
              <span>發動 3D 賽道引擎高低頻模擬轟鳴</span>
            </div>
            <div className="flex items-center space-x-2.5 text-left text-[11px] text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
              <span>啟動急煞、甩尾輪胎擦地動態尖叫</span>
            </div>
            <div className="flex items-center space-x-2.5 text-left text-[11px] text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 flex-shrink-0" />
              <span>載入大廳儀表與成就通知未來感立體聲</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const shareApplicationLink = () => {
    const shareData = {
      title: "Turbo 3D Racing - 跨平台多人賽車端點對決",
      text: `加入我的 3D 賽車房間 ${currentRoom ? currentRoom.id : "來與我 PK 改裝車輛！"}`,
      url: window.location.href,
    };
    if (navigator.share) {
      navigator.share(shareData).catch(console.error);
    } else {
      navigator.clipboard.writeText(window.location.href);
      alert("已複製遊戲邀請連結！可分享至 Line 或 Facebook 讓好友點擊直接跨平台對抗！");
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-950 text-white select-none font-sans">
      
      {/* GLOBAL NAVBAR HEADER */}
      <header className="flex justify-between items-center bg-slate-900 px-6 py-4 border-b border-slate-800">
        <div className="flex items-center space-x-3 cursor-pointer" onClick={() => handleScreenChange('landing')}>
          <div className="bg-gradient-to-r from-cyan-500 to-indigo-600 p-2 rounded-xl text-white shadow-lg">
            <Gauge className="w-6 h-6 animate-spin-slow" style={{ animationDuration: '6s' }} />
          </div>
          <div>
            <span className="text-sm font-black font-sans tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-pink-500 block uppercase">
              TURBO RACER 3D
            </span>
            <span className="text-[10px] text-slate-400 block tracking-widest uppercase font-mono mt-0.5">
              3D 多人連線極速對決賽車
            </span>
          </div>
        </div>

        {/* Network and Action cluster */}
        <div className="flex items-center space-x-4">
          {connStatus === 'connected' && (
            <div className="flex items-center space-x-1.5 bg-cyan-950/40 border border-cyan-800/40 px-3 py-1.5 rounded-lg">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              <span className="text-[10px] font-mono font-bold text-cyan-400 uppercase">SERVER ONLINE</span>
            </div>
          )}

          {currentRoom && (
            <button
              onClick={shareApplicationLink}
              id="share-lobby-btn"
              className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition text-xs font-bold flex items-center space-x-2 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">發送好友邀請</span>
            </button>
          )}
        </div>
      </header>

      {/* WORKSPACE SCREEN SEGMENT ROUTER */}
      <main className="flex-1 overflow-hidden relative">
        {screen === 'landing' && (
          <div id="landing-main-view" className="h-full w-full flex flex-col items-center justify-center p-6 bg-slate-950/90 relative overflow-y-auto">
            {/* Visual background atmospheric shapes */}
            <div className="absolute top-[20%] left-[20%] w-72 h-72 bg-cyan-500/10 rounded-full filter blur-3xl pointer-events-none" />
            <div className="absolute bottom-[20%] right-[20%] w-72 h-72 bg-pink-500/10 rounded-full filter blur-3xl pointer-events-none" />

            <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl relative z-10 text-center">
              <div className="w-16 h-16 bg-gradient-to-tr from-cyan-400 to-indigo-600 rounded-2xl mx-auto flex items-center justify-center shadow-lg shadow-cyan-500/20 mb-5">
                <Gauge className="w-9 h-9 text-white" />
              </div>

              <h1 className="text-2xl font-black uppercase text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-indigo-400 tracking-wide">
                建立個人賽車形象
              </h1>
              <p className="text-xs text-slate-400 mt-2 mb-6 leading-relaxed">
                高擬真 Web 3D 賽車，支援跨平台手機與電腦連線遊玩。
              </p>

              <div className="space-y-4 text-left">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 font-mono">
                    輸入競速暱稱 (RACER INITIALS)
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    placeholder="輸入賽客名字..."
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3.5 text-slate-100 font-bold focus:outline-none focus:border-cyan-500 transition-all font-sans"
                  />
                </div>

                {/* Shortcuts action cards */}
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    onClick={() => handleScreenChange('garage')}
                    id="enter-garage-btn"
                    className="p-4 bg-slate-950 border border-slate-850 hover:border-pink-500/50 rounded-2xl text-left transition hover:shadow-lg hover:shadow-pink-500/5 group cursor-pointer"
                  >
                    <div className="bg-pink-500/10 p-2 rounded-xl w-8 h-8 flex items-center justify-center mb-3">
                      <Car className="w-4 h-4 text-pink-500" />
                    </div>
                    <span className="text-sm font-bold block group-hover:text-pink-400">極速改車房</span>
                    <span className="text-[9px] text-slate-500 block mt-1">選用空力套件與配件</span>
                  </button>

                  <button
                    onClick={() => {
                      handleScreenChange('lobby');
                      fetchLobbiesList();
                    }}
                    id="goto-matchmaker-btn"
                    className="p-4 bg-slate-950 border border-slate-850 hover:border-cyan-500/50 rounded-2xl text-left transition hover:shadow-lg hover:shadow-cyan-500/5 group cursor-pointer"
                  >
                    <div className="bg-cyan-500/10 p-2 rounded-xl w-8 h-8 flex items-center justify-center mb-3">
                      <Users className="w-4 h-4 text-cyan-400" />
                    </div>
                    <span className="text-sm font-bold block group-hover:text-cyan-400">連線大賽廳</span>
                    <span className="text-[9px] text-slate-500 block mt-1">創建與朋友連線 PK</span>
                  </button>
                </div>

                {/* Single Player Practice Hero Card */}
                <button
                  onClick={() => {
                    audioSystem.playClick("medium");
                    setShowPracticeSetup(true);
                  }}
                  id="goto-practice-setup-btn"
                  className="w-full mt-3 p-4 bg-gradient-to-r from-cyan-950/40 to-indigo-950/40 border border-cyan-500/50 hover:border-cyan-400 rounded-2xl text-left transition hover:shadow-lg hover:shadow-cyan-500/10 group flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center space-x-3.5">
                    <div className="bg-cyan-500/15 p-2.5 rounded-xl w-10 h-10 flex items-center justify-center">
                      <Play className="w-5 h-5 text-cyan-400 fill-cyan-400/20 animate-pulse" />
                    </div>
                    <div>
                      <span className="text-sm font-bold block group-hover:text-cyan-300">單人練習賽</span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">離線單機競速！測試改車與賽道手感</span>
                    </div>
                  </div>
                  <div className="bg-cyan-500/10 border border-cyan-500/20 px-3 py-1.5 rounded-xl text-right">
                    <span className="text-xs font-mono font-bold text-cyan-400 block">OFFLINE</span>
                    <span className="text-[8px] uppercase tracking-widest text-slate-500 block font-mono">PRACTICE</span>
                  </div>
                </button>

                {/* Wide Achievements Wall action card */}
                <button
                  onClick={() => handleScreenChange('achievements')}
                  id="goto-achievements-btn"
                  className="w-full mt-3 p-4 bg-slate-950 border border-slate-850 hover:border-amber-500/50 rounded-2xl text-left transition hover:shadow-lg hover:shadow-amber-500/5 group flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center space-x-3.5">
                    <div className="bg-amber-500/10 p-2.5 rounded-xl w-10 h-10 flex items-center justify-center">
                      <Award className="w-5 h-5 text-amber-500 animate-pulse" />
                    </div>
                    <div>
                      <span className="text-sm font-bold block group-hover:text-amber-400">榮譽勳章展示牆</span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">達成賽事里程碑解鎖尊榮流光</span>
                    </div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl text-right">
                    <span className="text-xs font-mono font-bold text-amber-400 block">
                      {achStats.unlocked} / {achStats.total}
                    </span>
                    <span className="text-[8px] uppercase tracking-widest text-slate-500 block font-mono">勳章 UNLOCKED</span>
                  </div>
                </button>

                {/* Download and Install Game App Card */}
                <div className="w-full mt-3 p-4 bg-gradient-to-r from-emerald-950/30 to-teal-950/30 border border-emerald-500/30 rounded-2xl text-left flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center space-x-3.5">
                    <div className="bg-emerald-500/15 p-2.5 rounded-xl w-10 h-10 flex items-center justify-center flex-shrink-0">
                      <Download className="w-5 h-5 text-emerald-400 animate-bounce" />
                    </div>
                    <div>
                      <span className="text-sm font-bold block text-slate-100">下載並安裝遊戲 App</span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">將遊戲保存至電腦/手機桌面，享極速全螢幕與離線賽事</span>
                    </div>
                  </div>
                  <div className="flex space-x-2 flex-shrink-0 w-full md:w-auto">
                    <button
                      type="button"
                      onClick={() => {
                        audioSystem.playClick("high");
                        setShowInstallGuide(true);
                      }}
                      className="flex-1 md:flex-none px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-xl text-[10px] font-bold uppercase tracking-wider cursor-pointer transition text-center"
                    >
                      手動下載教學
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (deferredPrompt) {
                          audioSystem.playClick("high");
                          deferredPrompt.prompt();
                          const { outcome } = await deferredPrompt.userChoice;
                          if (outcome === 'accepted') {
                            setDeferredPrompt(null);
                          }
                        } else {
                          audioSystem.playClick("medium");
                          alert("正在啟用 PWA 核心技術！如未彈出安裝視窗：\n\n1. Chrome / Edge 瀏覽器：可以點擊網址列最右側的「⊕ 安裝」按鈕。\n2. 手機 Safari 瀏覽器：點擊下方分享按鈕，向下捲動並點選「加入主畫面」。\n\n即可隨時隨地開啟 App 大開飆車！");
                        }
                      }}
                      className="flex-1 md:flex-none px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer transition text-center"
                    >
                      {isAppInstalled ? "已裝為 App 🏎️" : "一鍵安裝 App"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Information bottom bar */}
              <div className="mt-8 pt-5 border-t border-slate-800 text-[10px] text-slate-500 text-left font-sans leading-normal">
                <span className="font-bold text-slate-400 block mb-1">🎮 操作引導(電腦鍵盤)：</span>
                - W 或 上方向鍵：前進加速<br />
                - S 或 下方向鍵：煞車/倒車<br />
                - A / D 或 左右鍵：方向盤控制<br />
                - 空白鍵：精準急甩 (漂移特效)<br />
                - Enter 鍵：呼叫網路聊聊訊息
              </div>
            </div>

            {/* Offline Practice Setup Overlay Modal */}
            {showPracticeSetup && (
              <div className="absolute inset-0 z-55 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
                <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl relative z-55">
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-cyan-600/20 border border-cyan-500/30 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest text-cyan-400 font-mono shadow-md">
                    OFFLINE TESTING LAB
                  </div>

                  <h2 className="text-xl font-black uppercase text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-indigo-400 tracking-wide text-center mt-2 mb-5">
                    🏎️ 配置單人練習賽
                  </h2>
                  
                  <div className="space-y-4 text-left">
                    {/* Track Selection */}
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 font-mono">
                        選擇賽事跑道 (CHOOSE TRACK)
                      </label>
                      <div className="grid grid-cols-1 gap-2">
                        {Object.values(TRACKS).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              audioSystem.playClick("medium");
                              setPracticeTrackId(t.id);
                            }}
                            className={`p-3 rounded-xl border text-left flex justify-between items-center transition cursor-pointer ${
                              practiceTrackId === t.id
                                ? 'border-cyan-500 bg-cyan-500/10 shadow-[0_0_12px_rgba(6,182,212,0.1)]'
                                : 'border-slate-800 bg-slate-950/80 hover:border-slate-700'
                            }`}
                          >
                            <div className="pr-4">
                              <span className="text-sm font-bold block text-slate-200">{t.name}</span>
                              <span className="text-[10px] text-slate-400 block mt-0.5 leading-snug">{t.description}</span>
                            </div>
                            <span className={`text-[8px] uppercase font-mono font-bold px-2 py-0.5 rounded flex-shrink-0 border ${
                              t.difficulty === 'easy' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                              t.difficulty === 'medium' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                              'bg-rose-500/10 text-rose-400 border-rose-500/20'
                            }`}>
                              {t.difficulty}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* AI Competitors selection */}
                    <div className="grid grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-mono">
                          對手人數 (AI BOTS)
                        </label>
                        <select
                          value={practiceBotCount}
                          onChange={(e) => {
                            audioSystem.playClick("medium");
                            setPracticeBotCount(Number(e.target.value));
                          }}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-100 font-bold focus:outline-none focus:border-cyan-500 transition-all cursor-pointer"
                        >
                          <option value={1}>1 名 AI 選手</option>
                          <option value={2}>2 名 AI 選手</option>
                          <option value={3}>3 名 AI 選手</option>
                          <option value={4}>4 名 AI 選手</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-mono">
                          對手難度 (DIFFICULTY)
                        </label>
                        <select
                          value={practiceDifficulty}
                          onChange={(e) => {
                            audioSystem.playClick("medium");
                            setPracticeDifficulty(e.target.value as any);
                          }}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-100 font-bold focus:outline-none focus:border-cyan-500 transition-all cursor-pointer"
                        >
                          <option value="easy">嫩江菜鳥 (Easy)</option>
                          <option value="normal">標準極速 (Normal)</option>
                          <option value="hard">頂尖車神 (Hard)</option>
                        </select>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex space-x-3 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          audioSystem.playClick("medium");
                          setShowPracticeSetup(false);
                        }}
                        className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 rounded-xl font-bold transition text-[11px] uppercase tracking-widest cursor-pointer"
                      >
                        取消 / CANCEL
                      </button>
                      <button
                        type="button"
                        onClick={startPracticeRace}
                        className="flex-1 py-3 bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white rounded-xl font-bold transition text-[11px] uppercase tracking-widest cursor-pointer shadow-lg shadow-cyan-500/20"
                      >
                        發動狂飆 / START
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Offline App Download & Install Instructions Modal */}
            {showInstallGuide && (
              <div className="absolute inset-0 z-55 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
                <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl relative z-55 overflow-y-auto max-h-[90vh]">
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-emerald-600/20 border border-emerald-500/30 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest text-emerald-400 font-mono shadow-md">
                    APP DOWNLOAD CENTER
                  </div>

                  <h2 className="text-xl font-black uppercase text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-400 tracking-wide text-center mt-2 mb-4">
                    📥 下載與安裝遊戲指南
                  </h2>

                  <div className="space-y-4 text-xs text-slate-300 leading-relaxed text-left">
                    <p className="text-slate-400 pb-2 border-b border-slate-800">
                      本賽車遊戲已全面升級 PWA 引擎！只需簡單設定，就能像行動 App 般存放在電腦桌面或手機主畫面上，且完美支援單機離線遊玩與改車狀態儲存。
                    </p>

                    <div>
                      <h3 className="font-bold text-emerald-400 text-[13px] mb-1">🎮 手機安裝指南 (iOS / Safari)</h3>
                      <ul className="list-decimal list-inside space-y-1 pl-1">
                        <li>使用 iPhone/iPad 的 <span className="text-white font-semibold">Safari 瀏覽器</span> 開啟本遊戲網址。</li>
                        <li>點擊瀏覽器底部的 <span className="text-white font-semibold">「分享 (Share)」</span> 按鈕。</li>
                        <li>在分享選單中向下捲動，選擇 <span className="text-emerald-400 font-semibold">「加入主畫面 (Add to Home Screen)」</span>。</li>
                        <li>點擊右上角的「新增」，精美的賽車 App 圖示即刻出現在您的桌面！</li>
                      </ul>
                    </div>

                    <div>
                      <h3 className="font-bold text-emerald-400 text-[13px] mb-1">🤖 手機安裝指南 (Android / Chrome)</h3>
                      <ul className="list-decimal list-inside space-y-1 pl-1">
                        <li>使用手機 <span className="text-white font-semibold">Chrome</span> 瀏覽器開啟遊戲網頁。</li>
                        <li>點擊右上角三點選單按鈕，並點選 <span className="text-emerald-400 font-semibold">「安裝應用程式」</span>。</li>
                        <li>或直接點選首頁底部的「一鍵安裝 App」進行自動下載。</li>
                      </ul>
                    </div>

                    <div>
                      <h3 className="font-bold text-emerald-400 text-[13px] mb-1">💻 個人電腦安裝指南 (PC, Mac / Chrome, Edge)</h3>
                      <ul className="list-decimal list-inside space-y-1 pl-1">
                        <li>點擊網址列右側的 <span className="text-emerald-400 font-semibold">「⊕ 安裝 酷幻極速」</span> 按鈕圖示。</li>
                        <li>或在首頁直接點擊底部的「一鍵安裝 App」觸發系統下載與加入捷徑。</li>
                      </ul>
                    </div>

                    <div className="bg-slate-950/85 p-3.5 rounded-2xl border border-slate-850 mt-2">
                      <h3 className="font-bold text-cyan-400 text-[12px] mb-1.5 flex items-center space-x-1.5">
                        <span>📦 如何下載完整原始碼至本地執行？</span>
                      </h3>
                      <div className="text-[10px] text-slate-400 leading-relaxed pl-0.5 space-y-1">
                        <p>如果您希望備份遊戲，或在完全無網路的環境下部署和研究程式碼：</p>
                        <p>1. 點選網頁右上角 Google AI Studio 控制欄中的 <span className="text-white font-semibold">Settings（齒輪設定）</span> 圖示。</p>
                        <p>2. 在選單中點選 <span className="text-cyan-400 font-bold font-mono">「Export as ZIP」</span>，即可下載不經壓縮的完整原始程式碼包！</p>
                        <p>3. 下載後解壓縮，於資料夾內執行：</p>
                        <pre className="p-1 px-2 bg-slate-900 rounded border border-slate-800 text-[9px] text-emerald-400 font-mono w-full overflow-x-auto">npm install &amp;&amp; npm run dev</pre>
                        <p>4. 電腦將自動啟動本地開發伺服器，讓您隨時隨地離線自訂與運作專屬網頁遊戲！</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        audioSystem.playClick("low");
                        setShowInstallGuide(false);
                      }}
                      className="w-full mt-4 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl transition text-[11px] uppercase tracking-widest cursor-pointer text-center"
                    >
                      我瞭解了，開始體驗 / Close
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {screen === 'garage' && (
          <CarGarage
            config={carConfig}
            onChange={(next) => {
              setCarConfig(next);
              // Send the updated carConfig to the server if in a lobby
              if (socket && socket.readyState === WebSocket.OPEN && currentRoom) {
                socket.send(JSON.stringify({
                  type: "update-car-config",
                  payload: { carConfig: next }
                }));
              }
            }}
            onConfirm={() => {
              // Redirect back to lobby if we are already in a room, otherwise landing page
              if (currentRoom) {
                setScreen('lobby');
              } else {
                setScreen('landing');
              }
            }}
          />
        )}

        {screen === 'lobby' && (
          <LobbyList
            rooms={rooms}
            currentJoinedRoom={currentRoom}
            playerId={playerId}
            myReadyState={myReadyState}
            onRefreshRooms={fetchLobbiesList}
            onJoinOrCreateRoom={handleJoinOrCreateRoom}
            onToggleReady={handleToggleReady}
            onOpenGarage={() => setScreen('garage')}
          />
        )}

        {screen === 'race' && currentRoom && (
          <GameCanvas
            socket={socket}
            playerId={playerId}
            roomId={currentRoom.id}
            track={TRACKS[activeTrackId] || TRACKS["neon-grid"]}
            myCarConfig={carConfig}
            initialPlayers={currentRoom.players}
            roomState={currentRoom.state}
            onBackToLobby={handleLeaveRoom}
          />
        )}

        {screen === 'achievements' && (
          <AchievementDashboard onReturn={() => setScreen('landing')} />
        )}
      </main>

      {/* FLOATING TOAST MANAGER FOR REAL-TIME DECORATIONS */}
      <AchievementToastManager />

    </div>
  );
}
