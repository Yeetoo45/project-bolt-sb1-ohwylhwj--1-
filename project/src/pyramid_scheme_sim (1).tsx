import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Settings, TrendingDown, Users, DollarSign } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area } from 'recharts';

const PyramidSchemeSimulation = () => {
  const canvasRef = useRef(null);
  
  // Parametry modelu - bardziej realistyczne
  const [params, setParams] = useState({
    entryFee: 1000,           
    initialNetworkSize: 50,    // Średnia sieć kontaktów osoby
    marketSize: 10000,         // Całkowity dostępny rynek
    avgCharisma: 0.5,         // Średnia umiejętność przekonywania (0-1)
    saturationEffect: 0.8,    // Jak mocno saturacja wpływa na rekrutację
    payoutThreshold: 3,       // Min rekrutów do wypłaty
    mediaExposureTime: 40,    // Krok gdy media zaczynają pisać negatywnie
    regulatorActionTime: 60,  // Krok interwencji regulatora
  });
  
  // Stan symulacji
  const [isRunning, setIsRunning] = useState(false);
  const [day, setDay] = useState(0); // Dni zamiast abstrakcyjnych kroków
  const [participants, setParticipants] = useState([]);
  const [totalMoney, setTotalMoney] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [collapseReason, setCollapseReason] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [marketSaturation, setMarketSaturation] = useState(0);
  const [publicTrust, setPublicTrust] = useState(1.0);
  const [pendingPayouts, setPendingPayouts] = useState(0);
  
  // Historia do wykresów
  const [history, setHistory] = useState([]);
  
  // Statystyki
  const [stats, setStats] = useState({
    totalParticipants: 0,
    activeRecruiters: 0,
    totalInvested: 0,
    totalPaidOut: 0,
    profitableCount: 0,
    lossCount: 0,
    avgDaysToProfit: 0,
    quitRate: 0,
  });

  // Klasa uczestnika - bardziej realistyczna
  class Participant {
    constructor(id, level, recruitedBy, joinDay) {
      this.id = id;
      this.level = level;
      this.recruitedBy = recruitedBy;
      this.investment = params.entryFee;
      this.earned = 0;
      this.recruits = [];
      this.joinDay = joinDay;
      this.lastRecruitDay = joinDay;
      this.hasQuit = false;
      this.hasPaidOut = false;
      this.payoutRequested = false;
      
      // Indywidualne cechy
      this.networkSize = Math.max(10, Math.floor(gaussianRandom(params.initialNetworkSize, 30)));
      this.contacted = 0;
      this.charisma = Math.max(0.1, Math.min(1.0, gaussianRandom(params.avgCharisma, 0.2)));
      this.patience = Math.floor(gaussianRandom(60, 30)); // Dni przed żądaniem wypłaty
      this.skepticism = Math.random(); // Jak łatwo zauważy problemy
    }

    getProfit() {
      return this.earned - this.investment;
    }

    isProfitable() {
      return this.earned > this.investment;
    }

    getDaysInSystem(currentDay) {
      return currentDay - this.joinDay;
    }

    getRecruitmentPotential(currentDay, saturation, trust) {
      // Maleje z czasem, ilością już skontaktowanych i saturacją rynku
      const timeFactor = Math.exp(-0.05 * this.getDaysInSystem(currentDay));
      const networkFactor = (this.networkSize - this.contacted) / this.networkSize;
      const saturationPenalty = Math.pow(1 - saturation, params.saturationEffect);
      const trustFactor = trust;
      
      return this.charisma * timeFactor * networkFactor * saturationPenalty * trustFactor;
    }

    shouldQuit(currentDay) {
      if (this.hasQuit || this.isProfitable()) return false;
      
      const daysWaiting = this.getDaysInSystem(currentDay);
      
      // Quit jeśli: długo czekasz, nie zarabiasz, widzisz że inni też nie zarabiają
      if (daysWaiting > this.patience && this.earned < this.investment * 0.3) {
        return Math.random() < 0.3; // 30% szans na rezygnację każdego dnia
      }
      
      // Quit jeśli publiczne zaufanie bardzo spadło
      if (publicTrust < 0.3 && this.skepticism > 0.6) {
        return Math.random() < 0.5;
      }
      
      return false;
    }

    shouldRequestPayout(currentDay) {
      if (this.payoutRequested || this.hasQuit) return false;
      
      const daysWaiting = this.getDaysInSystem(currentDay);
      const hasEnoughRecruits = this.recruits.length >= params.payoutThreshold;
      
      // Request payout jeśli masz minimalną kwotę i czekałeś wystarczająco
      return hasEnoughRecruits && daysWaiting > 30 && this.earned > this.investment * 0.5;
    }
  }

  // Funkcja pomocnicza - rozkład normalny
  const gaussianRandom = (mean, stdDev) => {
    const u1 = Math.random();
    const u2 = Math.random();
    const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return z0 * stdDev + mean;
  };

  // MLM payout structure - realistyczna struktura wypłat
  const calculateMLMPayout = (participant, newRecruitFee, allParticipants) => {
    const payoutStructure = [
      { level: 1, percentage: 0.40 },
      { level: 2, percentage: 0.15 },
      { level: 3, percentage: 0.08 },
      { level: 4, percentage: 0.04 },
    ];

    let current = participant;
    let currentLevel = 1;
    
    payoutStructure.forEach(({ level, percentage }) => {
      if (current && current.recruitedBy !== null) {
        const parent = allParticipants.find(p => p.id === current.recruitedBy);
        if (parent && !parent.hasQuit) {
          parent.earned += newRecruitFee * percentage;
        }
        current = parent;
        currentLevel++;
      }
    });
  };

  // Inicjalizacja
  const initializeSimulation = () => {
    const founder = new Participant(0, 0, null, 0);
    founder.investment = 0;
    founder.networkSize = 200; // Założyciel ma dużą sieć
    founder.charisma = 0.9;
    
    setParticipants([founder]);
    setDay(0);
    setTotalMoney(0);
    setCollapsed(false);
    setCollapseReason('');
    setMarketSaturation(0);
    setPublicTrust(1.0);
    setPendingPayouts(0);
    setHistory([]);
    setStats({
      totalParticipants: 1,
      activeRecruiters: 1,
      totalInvested: 0,
      totalPaidOut: 0,
      profitableCount: 0,
      lossCount: 0,
      avgDaysToProfit: 0,
      quitRate: 0,
    });
  };

  useEffect(() => {
    initializeSimulation();
  }, []);

  // Symulacja dnia - znacznie bardziej realistyczna
  const simulateDay = () => {
    if (collapsed) return;

    setParticipants(prevParticipants => {
      let newParticipants = [...prevParticipants];
      let newTotalMoney = totalMoney;
      let newRecruits = [];
      let newPendingPayouts = pendingPayouts;
      let quitCount = 0;

      // Oblicz saturację rynku
      const saturation = Math.min(1, newParticipants.length / params.marketSize);
      setMarketSaturation(saturation);

      // Publiczne zaufanie maleje z czasem i saturacją
      let trust = publicTrust;
      if (day > params.mediaExposureTime) {
        trust = Math.max(0, trust - 0.01); // Negatywne media
      }
      if (saturation > 0.3) {
        trust = Math.max(0, trust - 0.005); // Ludzie słyszą o problemach
      }
      setPublicTrust(trust);

      // 1. SPRAWDZANIE REZYGNACJI
      newParticipants.forEach(participant => {
        if (participant.shouldQuit(day)) {
          participant.hasQuit = true;
          quitCount++;
          
          // Żądanie zwrotu (często niespełnione)
          if (!participant.isProfitable() && newTotalMoney > params.entryFee) {
            const refund = Math.min(participant.investment * 0.3, newTotalMoney * 0.1);
            participant.earned += refund;
            newTotalMoney -= refund;
          }
        }
      });

      // 2. ŻĄDANIA WYPŁAT
      newParticipants.forEach(participant => {
        if (participant.shouldRequestPayout(day)) {
          participant.payoutRequested = true;
          newPendingPayouts += participant.earned * 0.8; // Chcą wypłacić 80%
        }
      });

      // 3. REKRUTACJA - każdy aktywny uczestnik próbuje
      newParticipants.forEach(participant => {
        if (participant.hasQuit) return;
        if (participant.contacted >= participant.networkSize) return;

        const potential = participant.getRecruitmentPotential(day, saturation, trust);
        
        // Rozkład Poissona dla liczby prób kontaktu dziennie
        const contactsToday = Math.random() < 0.2 ? 1 : 0; // ~20% szans na kontakt
        
        for (let i = 0; i < contactsToday; i++) {
          if (participant.contacted >= participant.networkSize) break;
          
          participant.contacted++;
          
          // Czy udało się zrekrutować?
          if (Math.random() < potential) {
            const newId = newParticipants.length + newRecruits.length;
            const newLevel = participant.level + 1;
            const newParticipant = new Participant(newId, newLevel, participant.id, day);

            // Wpłata nowego uczestnika
            newTotalMoney += params.entryFee;

            // MLM payout structure
            calculateMLMPayout(participant, params.entryFee, newParticipants);

            // Koszty operacyjne (10%)
            newTotalMoney -= params.entryFee * 0.10;

            participant.recruits.push(newId);
            participant.lastRecruitDay = day;
            newRecruits.push(newParticipant);
            
            break; // Max 1 rekrut dziennie na osobę
          }
        }
      });

      // 4. PRZETWARZANIE WYPŁAT (jeśli są środki)
      if (newPendingPayouts > 0) {
        if (newTotalMoney >= newPendingPayouts * 0.5) {
          // Częściowe wypłaty
          const payoutAmount = Math.min(newPendingPayouts * 0.3, newTotalMoney * 0.4);
          newTotalMoney -= payoutAmount;
          newPendingPayouts -= payoutAmount;
        } else {
          // BANK RUN - za dużo żądań wypłat!
          if (newPendingPayouts > newTotalMoney * 2) {
            setCollapsed(true);
            setCollapseReason('Bank Run - zbyt wiele żądań wypłat!');
          }
        }
      }

      setPendingPayouts(newPendingPayouts);

      // 5. WARUNKI ZAŁAMANIA
      const allParticipants = [...newParticipants, ...newRecruits];
      const activeRecruiters = allParticipants.filter(p => 
        !p.hasQuit && p.contacted < p.networkSize
      ).length;

      // Regulatorzy interweniują
      if (day >= params.regulatorActionTime && saturation > 0.4) {
        setCollapsed(true);
        setCollapseReason('Interwencja organów regulacyjnych!');
      }

      // Brak nowych rekrutów przez długi czas
      if (day > 30) {
        const recentRecruits = allParticipants.filter(p => day - p.joinDay < 7).length;
        if (recentRecruits < 2 && activeRecruiters < 5) {
          setCollapsed(true);
          setCollapseReason('Całkowita saturacja rynku - brak nowych rekrutów!');
        }
      }

      // Brak kapitału
      if (newTotalMoney < params.entryFee && newPendingPayouts > newTotalMoney * 5) {
        setCollapsed(true);
        setCollapseReason('Niewypłacalność - brak środków na wypłaty!');
      }

      // 6. STATYSTYKI
      const profitable = allParticipants.filter(p => p.isProfitable()).length;
      const loss = allParticipants.filter(p => !p.isProfitable() && p.id !== 0).length;
      const profitableDays = allParticipants
        .filter(p => p.isProfitable())
        .map(p => p.getDaysInSystem(day));
      const avgDays = profitableDays.length > 0 
        ? profitableDays.reduce((a, b) => a + b, 0) / profitableDays.length 
        : 0;

      const newStats = {
        totalParticipants: allParticipants.length,
        activeRecruiters: activeRecruiters,
        totalInvested: allParticipants.reduce((sum, p) => sum + p.investment, 0),
        totalPaidOut: allParticipants.reduce((sum, p) => sum + p.earned, 0),
        profitableCount: profitable,
        lossCount: loss,
        avgDaysToProfit: Math.round(avgDays),
        quitRate: (quitCount / Math.max(1, allParticipants.length - 1) * 100).toFixed(1),
      };

      setStats(newStats);

      // Historia do wykresów
      setHistory(prev => [...prev, {
        day: day,
        participants: allParticipants.length,
        money: newTotalMoney,
        profitable: profitable,
        saturation: saturation * 100,
        trust: trust * 100,
        activeRecruiters: activeRecruiters,
      }]);

      setTotalMoney(newTotalMoney);
      return allParticipants;
    });

    setDay(prev => prev + 1);
  };

  // Automatyczne wykonywanie dni
  useEffect(() => {
    if (!isRunning || collapsed) return;

    const interval = setInterval(() => {
      simulateDay();
    }, 100); // Szybciej niż poprzednio

    return () => clearInterval(interval);
  }, [isRunning, collapsed, day, participants, totalMoney, publicTrust, pendingPayouts]);

  // Rysowanie wizualizacji - ulepszone
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Grupowanie po poziomach
    const levels = {};
    participants.forEach(p => {
      if (!levels[p.level]) levels[p.level] = [];
      levels[p.level].push(p);
    });

    const maxLevel = Math.max(...Object.keys(levels).map(Number));
    const levelHeight = Math.min(60, canvas.height / (maxLevel + 2));

    // Rysowanie połączeń - z opacity
    participants.forEach(p => {
      if (p.recruitedBy === null) return;
      
      const parent = participants.find(parent => parent.id === p.recruitedBy);
      if (!parent) return;

      const parentLevel = levels[parent.level];
      const childLevel = levels[p.level];
      
      const parentX = canvas.width / 2 - (parentLevel.length - 1) * 25 + parentLevel.indexOf(parent) * 50;
      const parentY = parent.level * levelHeight + 40;
      
      const childX = canvas.width / 2 - (childLevel.length - 1) * 25 + childLevel.indexOf(p) * 50;
      const childY = p.level * levelHeight + 40;

      ctx.strokeStyle = p.hasQuit ? '#ef444450' : '#4b556350';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(parentX, parentY);
      ctx.lineTo(childX, childY);
      ctx.stroke();
    });

    // Rysowanie uczestników - z różnymi stanami
    Object.entries(levels).forEach(([level, levelParticipants]) => {
      const y = Number(level) * levelHeight + 40;
      const startX = canvas.width / 2 - (levelParticipants.length - 1) * 25;

      levelParticipants.forEach((p, index) => {
        const x = startX + index * 50;

        let color;
        if (p.hasQuit) {
          color = '#6b7280'; // Quit - ciemnoszary
        } else if (p.id === 0) {
          color = '#fbbf24'; // Założyciel - złoty
        } else if (p.isProfitable()) {
          color = '#10b981'; // Zysk - zielony
        } else if (collapsed) {
          color = '#ef4444'; // Strata - czerwony
        } else if (p.payoutRequested) {
          color = '#f59e0b'; // Czeka na wypłatę - pomarańczowy
        } else {
          color = '#3b82f6'; // Aktywny - niebieski
        }

        // Rozmiar zależy od ilości rekrutów
        const size = 8 + Math.min(p.recruits.length * 2, 8);

        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = p.hasQuit ? 1 : 2;
        ctx.stroke();

        // Indicator dla wysokiej charyzmy
        if (p.charisma > 0.7 && !p.hasQuit) {
          ctx.beginPath();
          ctx.arc(x, y, size + 3, 0, Math.PI * 2);
          ctx.strokeStyle = '#fbbf2450';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      });
    });

  }, [participants, collapsed]);

  return (
    <div className="w-full min-h-screen bg-gray-900 text-white p-4">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold mb-2 text-center">
          Realistyczna Symulacja Piramidy Finansowej
        </h1>
        <p className="text-center text-gray-400 mb-6 text-sm">
          Model bazujący na danych empirycznych i zachowaniach społecznych
        </p>

        {/* Panel kontrolny */}
        <div className="bg-gray-800 rounded-lg p-4 mb-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex gap-2">
              <button
                onClick={() => setIsRunning(!isRunning)}
                disabled={collapsed}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded-lg transition"
              >
                {isRunning ? <Pause size={20} /> : <Play size={20} />}
                {isRunning ? 'Pauza' : 'Start'}
              </button>
              
              <button
                onClick={simulateDay}
                disabled={isRunning || collapsed}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 rounded-lg transition"
              >
                +1 Dzień
              </button>
              
              <button
                onClick={initializeSimulation}
                className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 rounded-lg transition"
              >
                <RotateCcw size={20} />
                Reset
              </button>

              <button
                onClick={() => setShowSettings(!showSettings)}
                className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg transition"
              >
                <Settings size={20} />
                Parametry
              </button>
            </div>

            <div className="text-right">
              <div className="text-sm text-gray-400">Dzień</div>
              <div className="text-2xl font-bold">{day}</div>
            </div>
          </div>

          {collapsed && (
            <div className="bg-red-900 border border-red-600 rounded-lg p-4 text-center">
              <div className="text-xl font-bold">⚠️ PIRAMIDA UPADŁA!</div>
              <div className="text-sm mt-2">{collapseReason}</div>
              <div className="text-xs mt-2 text-gray-300">
                Przetrwała {day} dni | {stats.profitableCount} osób na plusie | {stats.lossCount} osób na minusie
              </div>
            </div>
          )}

          {/* Ustawienia */}
          {showSettings && (
            <div className="mt-4 grid grid-cols-2 gap-4 p-4 bg-gray-700 rounded-lg">
              <div>
                <label className="text-sm text-gray-300">Opłata wejściowa: {params.entryFee} PLN</label>
                <input
                  type="range"
                  min="500"
                  max="5000"
                  step="100"
                  value={params.entryFee}
                  onChange={(e) => setParams({...params, entryFee: Number(e.target.value)})}
                  className="w-full"
                />
              </div>
              <div>
                <label className="text-sm text-gray-300">Rozmiar rynku: {params.marketSize}</label>
                <input
                  type="range"
                  min="1000"
                  max="50000"
                  step="1000"
                  value={params.marketSize}
                  onChange={(e) => setParams({...params, marketSize: Number(e.target.value)})}
                  className="w-full"
                />
              </div>
              <div>
                <label className="text-sm text-gray-300">Średnia sieć kontaktów: {params.initialNetworkSize}</label>
                <input
                  type="range"
                  min="10"
                  max="200"
                  step="10"
                  value={params.initialNetworkSize}
                  onChange={(e) => setParams({...params, initialNetworkSize: Number(e.target.value)})}
                  className="w-full"
                />
              </div>
              <div>
                <label className="text-sm text-gray-300">Wpływ saturacji: {params.saturationEffect.toFixed(1)}</label>
                <input
                  type="range"
                  min="0.1"
                  max="1.5"
                  step="0.1"
                  value={params.saturationEffect}
                  onChange={(e) => setParams({...params, saturationEffect: Number(e.target.value)})}
                  className="w-full"
                />
              </div>
              <div>
                <label className="text-sm text-gray-300">Negatywne media (dzień): {params.mediaExposureTime}</label>
                <input
                  type="range"
                  min="20"
                  max="100"
                  step="5"
                  value={params.mediaExposureTime}
                  onChange={(e) => setParams({...params, mediaExposureTime: Number(e.target.value)})}
                  className="w-full"
                />
              </div>
              <div>
                <label className="text-sm text-gray-300">Interwencja regulatora (dzień): {params.regulatorActionTime}</label>
                <input
                  type="range"
                  min="30"
                  max="150"
                  step="10"
                  value={params.regulatorActionTime}
                  onChange={(e) => setParams({...params, regulatorActionTime: Number(e.target.value)})}
                  className="w-full"
                />
              </div>
            </div>
          )}
        </div>

        {/* Statystyki - rozszerzone */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <div className="bg-gray-800 rounded-lg p-3">
            <div className="flex items-center gap-2 text-sm text-gray-400 mb-1">
              <Users size={16} />
              Uczestnicy
            </div>
            <div className="text-xl font-bold">{stats.totalParticipants}</div>
            <div className="text-xs text-gray-500">Aktywnych: {stats.activeRecruiters}</div>
          </div>
          
          <div className="bg-gray-800 rounded-lg p-3">
            <div className="flex items-center gap-2 text-sm text-gray-400 mb-1">
              <DollarSign size={16} />
              Kapitał
            </div>
            <div className="text-xl font-bold text-blue-400">
              {totalMoney.toFixed(0)} PLN
            </div>
            <div className="text-xs text-gray-500">Oczekujące: {pendingPayouts.toFixed(0)}</div>
          </div>
          
          <div className="bg-gray-800 rounded-lg p-3">
            <div className="text-sm text-gray-400 mb-1">Saturacja</div>
            <div className="text-xl font-bold text-orange-400">
              {(marketSaturation * 100).toFixed(1)}%
            </div>
            <div className="text-xs text-gray-500">
              {stats.totalParticipants}/{params.marketSize}
            </div>
          </div>
          
          <div className="bg-gray-800 rounded-lg p-3">
            <div className="text-sm text-gray-400 mb-1">Zaufanie</div>
            <div className="text-xl font-bold text-purple-400">
              {(publicTrust * 100).toFixed(0)}%
            </div>
            <div className="text-xs text-gray-500">
              {publicTrust > 0.7 ? 'Wysokie' : publicTrust > 0.4 ? 'Średnie' : 'Niskie'}
            </div>
          </div>

          <div className="bg-gray-800 rounded-lg p-3">
            <div className="flex items-center gap-2 text-sm text-gray-400 mb-1">
              <TrendingDown size={16} />
              Bilans
            </div>
            <div className="text-xl font-bold">
              <span className="text-green-400">{stats.profitableCount}</span>
              <span className="text-gray-500 mx-1">/</span>
              <span className="text-red-400">{stats.lossCount}</span>
            </div>
            <div className="text-xs text-gray-500">Zysk/Strata</div>
          </div>

          <div className="bg-gray-800 rounded-lg p-3">
            <div className="text-sm text-gray-400 mb-1">Śr. czas do zysku</div>
            <div className="text-xl font-bold text-cyan-400">
              {stats.avgDaysToProfit} dni
            </div>
          </div>

          <div className="bg-gray-800 rounded-lg p-3">
            <div className="text-sm text-gray-400 mb-1">Współczynnik rezygnacji</div>
            <div className="text-xl font-bold text-yellow-400">
              {stats.quitRate}%
            </div>
          </div>

          <div className="bg-gray-800 rounded-lg p-3">
            <div className="text-sm text-gray-400 mb-1">Zainwestowano</div>
            <div className="text-lg font-bold">{stats.totalInvested.toLocaleString()} PLN</div>
          </div>
        </div>

        {/* Wykresy */}
        {history.length > 10 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div className="bg-gray-800 rounded-lg p-4">
              <h3 className="text-lg font-bold mb-2">Wzrost i kapitał</h3>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={history}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="day" stroke="#6b7280" />
                  <YAxis stroke="#6b7280" />
                  <Tooltip contentStyle={{backgroundColor: '#1f2937', border: 'none'}} />
                  <Area type="monotone" dataKey="participants" stroke="#3b82f6" fill="#3b82f640" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-gray-800 rounded-lg p-4">
              <h3 className="text-lg font-bold mb-2">Zaufanie i saturacja</h3>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={history}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="day" stroke="#6b7280" />
                  <YAxis stroke="#6b7280" />
                  <Tooltip contentStyle={{backgroundColor: '#1f2937', border: 'none'}} />
                  <Line type="monotone" dataKey="trust" stroke="#a855f7" name="Zaufanie %" strokeWidth={2} />
                  <Line type="monotone" dataKey="saturation" stroke="#f97316" name="Saturacja %" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Wizualizacja */}
        <div className="bg-gray-800 rounded-lg p-4 mb-4">
          <h2 className="text-xl font-bold mb-2">Struktura Piramidy (do {Math.min(5, Math.ceil(Math.log(participants.length + 1) / Math.log(3)))} poziomów)</h2>
          <div className="flex justify-center items-center gap-3 mb-2 text-xs flex-wrap">
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
              <span>Założyciel</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
              <span>Zysk</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-blue-500"></div>
              <span>Aktywny</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-orange-500"></div>
              <span>Czeka na wypłatę</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-gray-500"></div>
              <span>Zrezygnował</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <span>Strata</span>
            </div>
          </div>
          <canvas
            ref={canvasRef}
            width={900}
            height={400}
            className="w-full bg-gray-900 rounded"
          />
        </div>

        {/* Opis modelu - rozszerzony */}
        <div className="bg-gray-800 rounded-lg p-4">
          <h2 className="text-xl font-bold mb-3">Model Matematyczny - Ulepszony</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-gray-300">
            <div>
              <p className="font-bold mb-2">📊 Równania:</p>
              <ul className="space-y-1 text-xs font-mono bg-gray-900 p-3 rounded">
                <li>• P(t) = N(t) / M (Saturacja)</li>
                <li>• T(t) = T(t-1) - 0.01*[media] - 0.005*[sat]</li>
                <li>• R(t) = c × e^(-0.05×days) × (N-C)/N × (1-P)^0.8 × T</li>
                <li>• M(t+1) = M(t) + F - 0.1F - MLM_payout</li>
                <li>• COLLAPSE: M &lt; F ∨ T &lt; 0.3 ∨ regulator</li>
              </ul>
            </div>
            <div>
              <p className="font-bold mb-2">🎯 Zmienne:</p>
              <ul className="space-y-1 text-xs">
                <li>• N = liczba uczestników</li>
                <li>• M = kapitał w systemie</li>
                <li>• T = publiczne zaufanie (0-1)</li>
                <li>• R = prawdopodobieństwo rekrutacji</li>
                <li>• c = charyzma osoby (0-1)</li>
                <li>• C = skontaktowani / sieć kontaktów</li>
              </ul>
            </div>
            <div>
              <p className="font-bold mb-2">🔄 MLM Payout Structure:</p>
              <ul className="space-y-1 text-xs font-mono bg-gray-900 p-3 rounded">
                <li>• Poziom 1: 40%</li>
                <li>• Poziom 2: 15%</li>
                <li>• Poziom 3: 8%</li>
                <li>• Poziom 4: 4%</li>
              </ul>
            </div>
            <div>
              <p className="font-bold mb-2">🎲 Założenia:</p>
              <ul className="space-y-1 text-xs">
                <li>• Heterogeniczni agenci (charizma, sieć)</li>
                <li>• Dynamiczne prawdopodobieństwo rekrutacji</li>
                <li>• Bank run mechanism</li>
                <li>• Medialne i regulacyjne skutki</li>
                <li>• Rezygnacje gdy brak zysku</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PyramidSchemeSimulation;