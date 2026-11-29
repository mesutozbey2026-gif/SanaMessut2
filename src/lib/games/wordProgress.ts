import type { GameId, QuizGameId } from '@/lib/games/types';
import type { GameProgressMap, LearningStatus, Word } from '@/lib/vocabulary';

export const LEARNING_GAME_IDS: GameId[] = [
  'flashcards', 'choose-word', 'find-image', 'turkish-find-image', 'read-choose', 'listen-choose',
  'matching', 'image-matching', 'type-word', 'image-type', 'listen-fi-tr', 'listen-tr-fi',
];

export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30, 60, 120, 240, 365];
export const REVIEW_CORRECT_GAMES_THRESHOLD = 2;

export interface WordProgressPatch {
  correct_count: number;
  wrong_count: number;
  last_studied_at: string;
  learned_at: string | null;
  review_count: number;
  learning_status: LearningStatus;
  completed_game_types: string[];
  game_progress: GameProgressMap;
}

function setGameProgress(word: Word, gameId: GameId, mastered: boolean): GameProgressMap {
  return {
    ...word.game_progress,
    [gameId]: { attempted: true, mastered },
  };
}

export function isGameMastered(word: Word, gameId: GameId): boolean {
  return word.game_progress?.[gameId]?.mastered === true;
}

export function getMasteredGameCount(word: Word): number {
  return LEARNING_GAME_IDS.filter((gameId) => isGameMastered(word, gameId)).length;
}

function isFullyMastered(progress: GameProgressMap): boolean {
  return LEARNING_GAME_IDS.every((gameId) => progress[gameId]?.mastered === true);
}

function buildFullyMasteredProgress(existing: GameProgressMap): GameProgressMap {
  const next: GameProgressMap = { ...existing };
  for (const gameId of LEARNING_GAME_IDS) {
    next[gameId] = { attempted: true, mastered: true };
  }
  return next;
}

function countCorrectlyCompletedGames(word: Word, currentGameProgress: GameProgressMap): number {
  return LEARNING_GAME_IDS.filter((gameId) => currentGameProgress[gameId]?.mastered === true).length;
}

function nextLearningStatus(
  status: LearningStatus,
  progress: GameProgressMap,
  correct: boolean,
  word: Word,
): LearningStatus {
  if (isFullyMastered(progress)) return 'learned';
  if (status === 'review' && correct) {
    const completedGames = countCorrectlyCompletedGames(word, progress);
    if (completedGames >= REVIEW_CORRECT_GAMES_THRESHOLD) return 'learned';
  }
  if (!correct) return 'review';
  return 'not_studied';
}

export function getProgressPatch(word: Word, gameId: QuizGameId, correct: boolean, nowIso: string): WordProgressPatch {
  const gameProgress = setGameProgress(word, gameId, correct);
  const allGamesCompleted = isFullyMastered(gameProgress);
  const becameLearned = allGamesCompleted && word.learning_status !== 'learned';

  let finalGameProgress = gameProgress;
  let finalStatus: LearningStatus;

  if (becameLearned) {
    finalStatus = 'learned';
  } else {
    const reviewBecameLearned =
      word.learning_status === 'review' &&
      correct &&
      countCorrectlyCompletedGames(word, gameProgress) >= REVIEW_CORRECT_GAMES_THRESHOLD;

    if (reviewBecameLearned) {
      finalStatus = 'learned';
      finalGameProgress = buildFullyMasteredProgress(gameProgress);
    } else {
      finalStatus = word.learning_status_manual && !allGamesCompleted
        ? word.learning_status
        : nextLearningStatus(word.learning_status, gameProgress, correct, word);
    }
  }

  return {
    correct_count: correct ? word.correct_count + 1 : word.correct_count,
    wrong_count: correct ? word.wrong_count : word.wrong_count + 1,
    last_studied_at: nowIso,
    learned_at: becameLearned || (word.learning_status === 'review' && correct && countCorrectlyCompletedGames(word, gameProgress) >= REVIEW_CORRECT_GAMES_THRESHOLD) ? (word.learned_at ?? nowIso) : word.learned_at,
    review_count: becameLearned || (word.learning_status === 'review' && correct && countCorrectlyCompletedGames(word, gameProgress) >= REVIEW_CORRECT_GAMES_THRESHOLD)
      ? (word.learning_status === 'review' ? word.review_count + 1 : word.review_count)
      : word.review_count,
    learning_status: finalStatus,
    completed_game_types: Array.from(new Set([...word.completed_game_types, gameId])),
    game_progress: finalGameProgress,
  };
}

export function getGameCompletionPatch(word: Word, gameId: GameId, nowIso: string): WordProgressPatch {
  const gameProgress = setGameProgress(word, gameId, true);
  const allGamesCompleted = isFullyMastered(gameProgress);
  const becameLearned = allGamesCompleted && word.learning_status !== 'learned';

  let finalGameProgress = gameProgress;
  let finalStatus: LearningStatus;

  if (becameLearned) {
    finalStatus = 'learned';
  } else {
    const reviewBecameLearned =
      word.learning_status === 'review' &&
      countCorrectlyCompletedGames(word, gameProgress) >= REVIEW_CORRECT_GAMES_THRESHOLD;

    if (reviewBecameLearned) {
      finalStatus = 'learned';
      finalGameProgress = buildFullyMasteredProgress(gameProgress);
    } else {
      finalStatus = word.learning_status_manual && !allGamesCompleted
        ? word.learning_status
        : nextLearningStatus(word.learning_status, gameProgress, true, word);
    }
  }

  return {
    correct_count: word.correct_count + 1,
    wrong_count: word.wrong_count,
    last_studied_at: nowIso,
    learned_at: becameLearned || (word.learning_status === 'review' && countCorrectlyCompletedGames(word, gameProgress) >= REVIEW_CORRECT_GAMES_THRESHOLD) ? (word.learned_at ?? nowIso) : word.learned_at,
    review_count: becameLearned || (word.learning_status === 'review' && countCorrectlyCompletedGames(word, gameProgress) >= REVIEW_CORRECT_GAMES_THRESHOLD)
      ? (word.learning_status === 'review' ? word.review_count + 1 : word.review_count)
      : word.review_count,
    learning_status: finalStatus,
    completed_game_types: Array.from(new Set([...word.completed_game_types, gameId])),
    game_progress: finalGameProgress,
  };
}
