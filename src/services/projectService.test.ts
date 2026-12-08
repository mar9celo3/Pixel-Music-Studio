import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyProject,
  LocalStorageProjectRepository,
  type StorageLike,
} from './projectService';
import { parseSrtContent } from './subtitleParser';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

test('LocalStorageProjectRepository saves, lists, reloads, and deletes projects without audio blobs', () => {
  const storage = createMemoryStorage();
  const repo = new LocalStorageProjectRepository(storage);

  const project = createEmptyProject('Mi Videoclip 16-Bit');
  const parsed = parseSrtContent('1\n00:00:01,000 --> 00:00:03,000\nHola estudio\n');
  project.audioFileName = 'tema_retro.mp3';
  project.audioDurationSec = 182.4;
  project.subtitleFileName = 'tema_retro.srt';
  project.subtitles = parsed.blocks;
  project.playbackPositionSec = 12.5;
  project.volume = 0.7;

  const saved = repo.saveProject(project);
  assert.equal(repo.getLastProjectId(), saved.id);

  const summaries = repo.listSummaries();
  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].name, 'Mi Videoclip 16-Bit');
  assert.equal(summaries[0].subtitleCount, 1);

  const loaded = repo.loadProject(saved.id);
  assert.ok(loaded);
  assert.equal(loaded.audioFileName, 'tema_retro.mp3');
  assert.equal(loaded.subtitles.length, 1);
  assert.equal(loaded.playbackPositionSec, 12.5);
  assert.equal(loaded.volume, 0.7);
  // Ensure no objectUrl property leaked into persisted project
  assert.equal('objectUrl' in loaded, false);

  repo.deleteProject(saved.id);
  assert.equal(repo.listSummaries().length, 0);
  assert.equal(repo.loadProject(saved.id), null);
});
