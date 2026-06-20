import React, { useState } from "react";
import { Track, RoomInfo, Player } from "../types";
import { TRACKS } from "../tracks";
import { Users, Plus, ShieldCheck, Flag, Play, RefreshCw, Car } from "lucide-react";

interface LobbyListProps {
  rooms: RoomInfo[];
  currentJoinedRoom: { id: string; trackId: string; state: 'lobby' | 'countdown' | 'racing' | 'finished'; players: Record<string, Player> } | null;
  playerId: string;
  myReadyState: boolean;
  onRefreshRooms: () => void;
  onJoinOrCreateRoom: (roomId: string, trackId: string) => void;
  onToggleReady: () => void;
  onOpenGarage: () => void;
}

export default function LobbyList({
  rooms,
  currentJoinedRoom,
  playerId,
  myReadyState,
  onRefreshRooms,
  onJoinOrCreateRoom,
  onToggleReady,
  onOpenGarage
}: LobbyListProps) {
  
  const [customRoomId, setCustomRoomId] = useState("");
  const [selectedTrackId, setSelectedTrackId] = useState("neon-grid");

  return (
    <div id="lobby-matchmaker-container" className="grid grid-cols-1 md:grid-cols-12 gap-6 p-6 h-full text-slate-100 bg-slate-950 font-sans overflow-y-auto">
      
      {/* LEFT COLUMN: ROOM CREATOR & TRACK SELECTOR (7 Cols) */}
      <div className="md:col-span-7 space-y-6">
        
        {/* Active room details card view if connected to room */}
        {currentJoinedRoom ? (
          <div id="joined-lobby-pane" className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-6 shadow-[0_4px_30px_rgba(0,255,255,0.1)]">
            <div className="flex justify-between items-start mb-6">
              <div>
                <span className="text-[10px] bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 px-3 py-1 rounded-full font-mono font-bold tracking-wider uppercase">
                  CONNECTED LOBBY / 已加入房間
                </span>
                <h2 className="text-2xl font-black font-sans uppercase mt-2">
                  房號：{currentJoinedRoom.id}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  選擇賽事地圖：{TRACKS[currentJoinedRoom.trackId]?.name || "加載中..."}
                </p>
              </div>

              <div className="flex space-x-2">
                <button
                  onClick={onOpenGarage}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 hover:border-slate-600 rounded-xl transition text-xs font-bold flex items-center space-x-1 cursor-pointer"
                >
                  <Car className="w-4 h-4 text-pink-500" />
                  <span>進入改裝車庫</span>
                </button>
              </div>
            </div>

            {/* Players list in lobby room */}
            <div className="space-y-3 mb-6 bg-slate-950/50 p-4 rounded-xl border border-slate-800">
              <h3 className="text-xs font-bold uppercase text-slate-400 font-mono tracking-widest flex items-center space-x-2">
                <Users className="w-4 h-4 text-cyan-400" />
                <span>準備大廳玩家列表 ({Object.keys(currentJoinedRoom.players).length})</span>
              </h3>

              <div className="space-y-2 mt-3">
                {Object.values(currentJoinedRoom.players).map((p) => {
                  const isMe = p.id === playerId;
                  const ready = p.isReady;

                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between p-3 rounded-lg border transition ${
                        isMe 
                          ? 'bg-cyan-500/5 border-cyan-500/30' 
                          : 'bg-slate-900/40 border-slate-900'
                      }`}
                    >
                      <div className="flex items-center space-x-3">
                        <div
                          className="w-4 h-4 rounded-full border border-white/20 shadow-sm"
                          style={{ backgroundColor: p.carConfig.paint }}
                        />
                        <div>
                          <span className="text-sm font-bold">{p.name} {isMe && "(我)"}</span>
                          <span className="text-[10px] text-slate-500 ml-2 font-mono">
                            {p.carConfig.bodyStyle === 'f1' ? '方程式' : p.carConfig.bodyStyle === 'muscle' ? '肌肉跑車' : '雙門轎跑'}
                          </span>
                        </div>
                      </div>

                      <div>
                        {ready ? (
                          <span className="text-xs font-bold text-emerald-400 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center space-x-1">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>已準備 (Ready)</span>
                          </span>
                        ) : (
                          <span className="text-xs text-amber-500 px-3 py-1 rounded-full bg-amber-500/5 border border-amber-500/10">
                            未準備 (Waiting)
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Toggle ready button */}
            <button
              onClick={onToggleReady}
              id="ready-checkbox-toggle"
              className={`w-full py-4 rounded-xl font-bold transition flex items-center justify-center space-x-2 shadow-lg tracking-widest text-sm uppercase cursor-pointer ${
                myReadyState
                  ? 'bg-slate-800 text-slate-400 border border-slate-700 hover:bg-slate-750'
                  : 'bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white shadow-cyan-500/20'
              }`}
            >
              <Play className="w-4 h-4" />
              <span>{myReadyState ? "取消準備 (CANCEL READY)" : "我已就緒！點擊準備 (CONFIRM READY)"}</span>
            </button>
            <p className="text-center text-[10px] text-slate-500 mt-3 font-mono">
              ※ 全體玩家點擊『準備』後，賽事將在 5 秒內正式啟動 countdown！
            </p>
          </div>
        ) : (
          /* Match creation & hosting settings if not in a room */
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <h2 className="text-lg font-black tracking-wider uppercase mb-5 flex items-center space-x-2 text-cyan-400">
              <Plus className="w-5 h-5" />
              <span>1. 建立全新賽道房間 (HOST A NEW GAME)</span>
            </h2>

            {/* Select track presets */}
            <div className="space-y-3 mb-6">
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest font-mono">
                選擇賽事跑道 (CHOOSE TRACK LAYOUT)
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {Object.values(TRACKS).map((trackOpt) => (
                  <button
                    key={trackOpt.id}
                    onClick={() => setSelectedTrackId(trackOpt.id)}
                    className={`relative p-4 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer h-36 ${
                      selectedTrackId === trackOpt.id
                        ? 'border-cyan-500 bg-cyan-500/5 shadow-[0_0_15px_rgba(6,182,212,0.15)]'
                        : 'border-slate-800 hover:border-slate-750 bg-slate-950/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-bold">{trackOpt.name.split(" ")[0]}</span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase font-mono ${
                          trackOpt.difficulty === 'easy' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                          trackOpt.difficulty === 'medium' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                          'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        }`}>
                          {trackOpt.difficulty}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-normal line-clamp-2 mt-1.5">{trackOpt.description}</p>
                    </div>
                    <div className="flex items-center space-x-1.5 text-[9px] text-slate-500 font-mono mt-2">
                      <Flag className="w-3 h-3 text-cyan-400" />
                      <span>寬度 {trackOpt.width}m</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Set custom room ID */}
            <div className="flex flex-col sm:flex-row space-y-3 sm:space-y-0 sm:space-x-3">
              <input
                type="text"
                placeholder="輸入自訂房間名稱 (例如: SPEED-88)..."
                value={customRoomId}
                onChange={(e) => setCustomRoomId(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-cyan-500 text-slate-200"
              />
              <button
                onClick={() => onJoinOrCreateRoom(customRoomId.trim().toUpperCase() || Math.random().toString(36).substring(2, 7).toUpperCase(), selectedTrackId)}
                id="create-room-btn"
                className="px-6 py-3 bg-cyan-600 hover:bg-cyan-500 text-white font-extrabold rounded-xl transition text-sm uppercase cursor-pointer"
              >
                創建房間 (Create)
              </button>
            </div>
          </div>
        )}

        {/* Tracks details display showcase */}
        <div className="bg-slate-900 border border-slate-830 rounded-2xl p-6 hidden md:block">
          <h3 className="text-xs font-bold uppercase text-slate-400 tracking-wider font-mono mb-4">
            賽道物理規格細節 (TRACK SPECIFICATIONS)
          </h3>
          <div className="space-y-4 text-xs font-mono">
            <div className="flex justify-between py-1 border-b border-slate-800">
              <span className="text-slate-500">電光網格 (NEON GRID)</span>
              <span className="text-cyan-400 font-bold">極快 (流暢柏油 / 0.985 阻力)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-800">
              <span className="text-slate-500">荒漠拉力 (DESERT RALLY)</span>
              <span className="text-amber-500 font-bold">一般 (飛砂泥土 / 0.96 阻力 / 越野胎優待)</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">太空高架 (SPACE HIGHWAY)</span>
              <span className="text-pink-500 font-bold">極速 (無重高空 / 0.99 阻力 / 掉落重置)</span>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: REFRESH ACTIVE ONLINE ROOMS LIST (5 Cols) */}
      <div className="md:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between min-h-[400px]">
        <div>
          <div className="flex justify-between items-center mb-5">
            <h2 className="text-lg font-black tracking-wider uppercase flex items-center space-x-2 text-cyan-400">
              <Users className="w-5 h-5 animate-pulse" />
              <span>2. 加入在線大廳 (JOIN GAME)</span>
            </h2>

            <button
              onClick={onRefreshRooms}
              id="refresh-channels-btn"
              title="重新整理大廳"
              className="p-2 border border-slate-805 hover:bg-slate-800 rounded-lg text-slate-400 transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
            {rooms.length === 0 ? (
              <div className="text-center py-12 text-slate-600 flex flex-col items-center">
                <Users className="w-8 h-8 text-slate-800 mb-2" />
                <p className="text-xs">目前沒有人在線上...</p>
                <p className="text-[10px] text-slate-700 mt-1">您可以點擊左側創建首座 3D 競速大廳！</p>
              </div>
            ) : (
              rooms.map((rm) => (
                <div
                  key={rm.id}
                  id={`room-item-${rm.id}`}
                  className="p-4 rounded-xl border border-slate-800 bg-slate-950/40 hover:bg-slate-950/80 transition flex items-center justify-between"
                >
                  <div className="overflow-hidden truncate">
                    <div className="font-mono font-bold text-sm text-cyan-400">{rm.id}</div>
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider block mt-1">
                      地圖: {TRACKS[rm.trackId]?.name.split(" ")[0]}
                    </span>
                    <span className="text-[10px] text-slate-600 block mt-0.5">
                      狀態: {rm.state === 'lobby' ? "👨‍👩‍👧‍👦 大廳組隊中" : rm.state === 'racing' ? "🏎 競速賽事中" : "🏁 比賽剛結束"}
                    </span>
                  </div>

                  <div className="flex items-center space-x-3 pl-2">
                    <span className="text-xs font-mono text-slate-400 font-bold whitespace-nowrap">
                      {rm.playerCount} 人
                    </span>
                    <button
                      onClick={() => onJoinOrCreateRoom(rm.id, rm.trackId)}
                      disabled={rm.state === 'racing'}
                      className={`px-3 py-2 rounded-lg text-xs font-bold uppercase transition cursor-pointer ${
                        rm.state === 'racing'
                          ? 'bg-slate-800 text-slate-600 border border-slate-850 cursor-not-allowed'
                          : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                      }`}
                    >
                      {rm.state === 'racing' ? "觀賽/客滿" : "加入 (Join)"}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Global summary tips footer */}
        <div className="mt-6 pt-4 border-t border-slate-800 text-[11px] text-slate-400 leading-relaxed font-sans">
          <p className="font-bold text-slate-300">💡 跨平台遊玩提示：</p>
          <p className="mt-1">您可以將此網址發送給您的好友。玩家可以同時在不同手機或電腦瀏覽器中，同步加入同一個房間 (例如：LOBBY7)，在 3D 世界中賽跑比對，並隨時於大腦語音聊天中互動！</p>
        </div>
      </div>

    </div>
  );
}
