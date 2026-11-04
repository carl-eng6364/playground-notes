export {
  NoteRepositoryError,
  NoteNotFoundError,
  DuplicateNoteError,
} from './errors.mjs';

export { InMemoryNoteRepository } from './in-memory-note-repository.mjs';

export {
  REPOSITORY_FORMAT_VERSION,
  createSnapshot,
  serializeSnapshot,
  parseSnapshot,
} from './serialization.mjs';

/** 统一公开仓储接口入口。 */
export { InMemoryNoteRepository as NoteRepository } from './in-memory-note-repository.mjs';
