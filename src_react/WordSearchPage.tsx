import { useState, useEffect, useMemo } from 'react';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Badge } from './ui/badge';
import { RefreshCw, Sparkles, CheckCircle2, Volume2, Zap, GraduationCap, Timer, Crown } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { useSpeech } from './useSpeech';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group';
import { useGameRecords } from './useGameRecords';
import Confetti from './Confetti';
import { CompletionPanel } from './CompletionPanel';

const WORDS = [
  { word: 'PAN', icon: <img src="public/pan.png" className="w-8 h-8 object-contain" />, label: 'PAN', color: 'orange' },
  { word: 'FRIDGE', icon: <img src="public/fridge.png" className="w-8 h-8 object-contain" />, label: 'FRIDGE', color: 'red' },
  { word: 'KNIFE', icon: <img src="public/knife.png" className="w-8 h-8 object-contain" />, label: 'KNIFE', color: 'orange' },
  { word: 'CUP', icon: <img src="public/cup.png" className="w-8 h-8 object-contain" />, label: 'CUP', color: 'red' },
  { word: 'SPOON', icon: <img src="public/spoon.png" className="w-8 h-8 object-contain" />, label: 'SPOON', color: 'orange' }
];

const WORD_COLORS: { [key: string]: { bg: string; border: string; text: string; gradient: string } } = {
  'orange': { bg: 'bg-orange-200', border: 'border-orange-500', text: 'text-orange-900', gradient: 'from-orange-300 to-orange-400' },
  'red': { bg: 'bg-red-200', border: 'border-red-500', text: 'text-red-900', gradient: 'from-red-300 to-red-400' }
};

type Position = { row: number; col: number };
type Direction = 'horizontal' | 'vertical' | 'diagonal-down' | 'diagonal-up';
type Difficulty = 'easy' | 'hard';
const GRID_SIZE = 8;
const RANDOM_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// --- Lógica de Geração do Grid ---
const createEmptyGrid = () => Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(''));

const canPlaceWord = (grid: string[][], word: string, row: number, col: number, direction: Direction): boolean => {
  if (direction === 'horizontal' && col + word.length > GRID_SIZE) return false;
  if (direction === 'vertical' && row + word.length > GRID_SIZE) return false;
  if (direction === 'diagonal-down' && (row + word.length > GRID_SIZE || col + word.length > GRID_SIZE)) return false;
  if (direction === 'diagonal-up' && (row - word.length + 1 < 0 || col + word.length > GRID_SIZE)) return false;

  for (let i = 0; i < word.length; i++) {
    let r = row, c = col;
    if (direction === 'vertical') r += i;
    else if (direction === 'horizontal') c += i;
    else if (direction === 'diagonal-down') { r += i; c += i; }
    else if (direction === 'diagonal-up') { r -= i; c += i; }
    if (grid[r][c] !== '' && grid[r][c] !== word[i]) return false;
  }
  return true;
};

const placeWord = (grid: string[][], word: string, row: number, col: number, direction: Direction): Position[] => {
  const positions: Position[] = [];
  for (let i = 0; i < word.length; i++) {
    let r = row, c = col;
    if (direction === 'vertical') r += i;
    else if (direction === 'horizontal') c += i;
    else if (direction === 'diagonal-down') { r += i; c += i; }
    else if (direction === 'diagonal-up') { r -= i; c += i; }
    grid[r][c] = word[i];
    positions.push({ row: r, col: c });
  }
  return positions;
};

const generateGrid = (difficulty: Difficulty) => {
  const grid = createEmptyGrid();
  const placements: { [key: string]: Position[] } = {};
  const directions: Direction[] = difficulty === 'easy' ? ['horizontal', 'vertical'] : ['horizontal', 'vertical', 'diagonal-down', 'diagonal-up'];
  
  [...WORDS].sort(() => Math.random() - 0.5).forEach(({ word }) => {
    let placed = false;
    let attempts = 0;
    while (!placed && attempts < 100) {
      const dir = directions[Math.floor(Math.random() * directions.length)];
      const r = Math.floor(Math.random() * GRID_SIZE);
      const c = Math.floor(Math.random() * GRID_SIZE);
      if (canPlaceWord(grid, word, r, c, dir)) {
        placements[word] = placeWord(grid, word, r, c, dir);
        placed = true;
      }
      attempts++;
    }
  });

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] === '') grid[r][c] = RANDOM_LETTERS[Math.floor(Math.random() * 26)];
    }
  }
  return { grid, placements };
};

// --- Componente Principal ---
export default function WordSearchPage({ onComplete, onContinueToCrossword }: any) {
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [puzzleKey, setPuzzleKey] = useState(0);
  const [foundWords, setFoundWords] = useState<Set<string>>(new Set());
  const [selectedCells, setSelectedCells] = useState<Set<string>>(new Set());
  const [cellColors, setCellColors] = useState<Map<string, string>>(new Map());
  const [isSelecting, setIsSelecting] = useState(false);
  const [currentSelection, setCurrentSelection] = useState<Position[]>([]);
  const [startCell, setStartCell] = useState<Position | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [showCompletion, setShowCompletion] = useState(false);

  const { speak } = useSpeech();
  const { addWordSearchRecord, getBestWordSearchScore } = useGameRecords();

  const { grid, wordPositions } = useMemo(() => generateGrid(difficulty), [puzzleKey, difficulty]);

  useEffect(() => {
    const timer = setInterval(() => setElapsedTime(prev => prev + 1), 1000);
    if (foundWords.size === WORDS.length) clearInterval(timer);
    return () => clearInterval(timer);
  }, [foundWords.size]);

  const handleMouseDown = (row: number, col: number) => {
    setIsSelecting(true);
    setStartCell({ row, col });
    setCurrentSelection([{ row, col }]);
  };

  const handleMouseEnter = (row: number, col: number) => {
    if (!isSelecting || !startCell) return;
    const cells: Position[] = [];
    const rDiff = row - startCell.row;
    const cDiff = col - startCell.col;
    const steps = Math.max(Math.abs(rDiff), Math.abs(cDiff));
    
    if (rDiff === 0 || cDiff === 0 || Math.abs(rDiff) === Math.abs(cDiff)) {
      const rStep = rDiff === 0 ? 0 : rDiff / steps;
      const cStep = cDiff === 0 ? 0 : cDiff / steps;
      for (let i = 0; i <= steps; i++) {
        cells.push({ row: Math.round(startCell.row + i * rStep), col: Math.round(startCell.col + i * cStep) });
      }
      setCurrentSelection(cells);
    }
  };

  const handleMouseUp = () => {
    if (!isSelecting) return;
    setIsSelecting(false);
    const word = currentSelection.map(p => grid[p.row][p.col]).join('');
    const reversed = word.split('').reverse().join('');
    const match = WORDS.find(w => (w.word === word || w.word === reversed) && !foundWords.has(w.word));

    if (match) {
      const newFound = new Set(foundWords).add(match.word);
      setFoundWords(newFound);
      const newColors = new Map(cellColors);
      currentSelection.forEach(p => {
        setSelectedCells(prev => new Set(prev).add(`${p.row}-${p.col}`));
        newColors.set(`${p.row}-${p.col}`, match.color);
      });
      setCellColors(newColors);
      speak(match.word);
      toast.success(`Encontrou: ${match.word}!`);

      if (newFound.size === WORDS.length) {
        addWordSearchRecord(difficulty, 1000, elapsedTime);
        onComplete?.(elapsedTime, difficulty);
        setTimeout(() => setShowCompletion(true), 500);
      }
    }
    setCurrentSelection([]);
  };

  return (
    <div className="w-full max-w-5xl mx-auto p-4" onMouseUp={handleMouseUp}>
      <CompletionPanel 
        show={showCompletion} 
        title="Parabéns!" 
        explanation={`Você completou o nível ${difficulty === 'easy' ? 'Fácil' : 'Difícil'} em ${elapsedTime}s!`}
        onContinue={() => {
          if (difficulty === 'easy') { setDifficulty('hard'); setPuzzleKey(k => k + 1); setShowCompletion(false); setFoundWords(new Set()); setSelectedCells(new Set()); setElapsedTime(0); }
          else setShowCompletion(false);
        }}
      />
      {foundWords.size === WORDS.length && <Confetti />}

      <Card className="bg-white/80 backdrop-blur-md shadow-xl border-0 overflow-hidden">
        <CardContent className="p-8">
          <div className="flex flex-col md:flex-row gap-8">
            {/* Grid de Letras */}
            <div className="relative bg-purple-50 p-6 rounded-3xl border-2 border-purple-100 shadow-inner">
              <div className="grid grid-cols-8 gap-2">
                {grid.map((row, r) => row.map((letter, c) => {
                  const isSel = selectedCells.has(`${r}-${c}`);
                  const isCur = currentSelection.some(p => p.row === r && p.col === c);
                  const color = cellColors.get(`${r}-${c}`);
                  return (
                    <motion.div
                      key={`${r}-${c}`}
                      onMouseDown={() => handleMouseDown(r, c)}
                      onMouseEnter={() => handleMouseEnter(r, c)}
                      className={`w-10 h-10 md:w-12 md:h-12 flex items-center justify-center rounded-lg text-lg font-bold cursor-pointer select-none transition-all
                        ${isSel ? `${WORD_COLORS[color || '']?.bg} ${WORD_COLORS[color || '']?.text} scale-110 shadow-md` : isCur ? 'bg-indigo-200 text-indigo-900' : 'bg-white text-gray-700 hover:bg-purple-100'}`}
                    >
                      {letter}
                    </motion.div>
                  );
                }))}
              </div>
            </div>

            {/* Lista de Palavras */}
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-purple-800">Palavras</h3>
                <div className="flex gap-2">
                  <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200"><Timer size={14} className="mr-1" /> {elapsedTime}s</Badge>
                  <Button size="sm" variant="ghost" onClick={() => setPuzzleKey(k => k + 1)}><RefreshCw size={14} /></Button>
                </div>
              </div>
              
              <div className="grid grid-cols-1 gap-2">
                {WORDS.map(w => (
                  <motion.div
                    key={w.word}
                    className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all ${foundWords.has(w.word) ? `${WORD_COLORS[w.color].bg} ${WORD_COLORS[w.color].border} opacity-100` : 'bg-white border-gray-100 opacity-60'}`}
                  >
                    <div className="p-2 bg-white rounded-lg shadow-sm">{w.icon}</div>
                    <span className="font-semibold flex-1">{w.label}</span>
                    {foundWords.has(w.word) && <CheckCircle2 className="text-green-600" size={20} />}
                  </motion.div>
                ))}
              </div>

              <ToggleGroup type="single" value={difficulty} onValueChange={(v) => v && setDifficulty(v as Difficulty)} className="justify-start mt-4">
                <ToggleGroupItem value="easy" className="data-[state=on]:bg-green-500 data-[state=on]:text-white">Fácil</ToggleGroupItem>
                <ToggleGroupItem value="hard" className="data-[state=on]:bg-red-500 data-[state=on]:text-white">Difícil</ToggleGroupItem>
              </ToggleGroup>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
