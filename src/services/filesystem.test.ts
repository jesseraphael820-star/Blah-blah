import { beforeEach, describe, expect, it } from 'vitest';
import * as act from '@/app/actions';
import { getState, resetState } from '@/app/systemStore';
import * as v from './filesystem';

beforeEach(resetState);
const fs = () => getState().fs;

describe('virtual filesystem', () => {
  it('creates, finds and renames', () => {
    const d = act.createFolder(v.DOCUMENTS, 'Plans'), f = act.createFile(d.id, { name: 'a.txt', content: 'hello' });
    expect(v.pathOf(fs(), f.id)).toBe('C:\\Users\\User\\Documents\\Plans\\a.txt');
    act.renameItem(f.id, 'b.txt'); expect(v.findChild(fs(), d.id, 'B.TXT')?.id).toBe(f.id);
  });
  it('rejects unsafe or empty names', () => { for (const n of ['', '   ', 'a/b', 'a\\b', 'a:b', '..', 'a?']) expect(() => v.validateName(n), n).toThrow(v.FsError); });
  it('avoids collisions', () => {
    const a = act.createFolder(v.DOCUMENTS), b = act.createFolder(v.DOCUMENTS);
    expect(b.name).not.toBe(a.name); expect(() => act.renameItem(b.id, a.name)).toThrow(v.FsError);
  });
  it('refuses to move a folder into itself', () => {
    const a = act.createFolder(v.DOCUMENTS, 'A'), b = act.createFolder(a.id, 'B');
    expect(() => v.moveNode(fs(), a.id, b.id)).toThrow(v.FsError); expect(() => v.moveNode(fs(), a.id, a.id)).toThrow(v.FsError);
  });
  it('protects system folders', () => { expect(() => v.trashNode(fs(), v.HOME)).toThrow(v.FsError); expect(() => v.renameNode(fs(), v.ROOT, 'D')).toThrow(v.FsError); });
  it('deletes to the bin and restores with contents', () => {
    const a = act.createFolder(v.DOCUMENTS, 'A'), f = act.createFile(a.id, { name: 'x.txt', content: '1' });
    act.trashItems([a.id]);
    expect(v.childrenOf(fs(), v.DOCUMENTS).some((n) => n.id === a.id)).toBe(false); expect(v.isTrashed(fs(), f.id)).toBe(true); expect(v.trashedItems(fs()).map((n) => n.id)).toEqual([a.id]);
    act.restoreItems([a.id]); expect(v.pathOf(fs(), f.id)).toContain('Documents\\A\\x.txt'); expect(v.trashedItems(fs())).toHaveLength(0);
  });
  it('restores somewhere sensible when the original folder is gone', () => {
    const a = act.createFolder(v.DOCUMENTS, 'A'), f = act.createFile(a.id, { name: 'x.txt' });
    act.trashItems([f.id]); act.trashItems([a.id]); act.restoreItems([f.id]);
    expect(v.isTrashed(fs(), f.id)).toBe(false); expect(v.need(fs(), v.need(fs(), f.id).parentId!)).toBeTruthy();
  });
  it('purges a whole subtree and copies deeply', () => {
    const a = act.createFolder(v.DOCUMENTS, 'A'), f = act.createFile(a.id, { name: 'x.txt', content: 'q' });
    const c = v.copyNode(fs(), a.id, v.DOWNLOADS); expect(v.childrenOf(c.fs, c.node.id)[0].content).toBe('q');
    const p = v.purgeNode(v.trashNode(fs(), a.id), a.id); expect(p[a.id]).toBeUndefined(); expect(p[f.id]).toBeUndefined();
  });
  it('cut and paste moves, copy and paste duplicates', () => {
    const f = act.createFile(v.DOCUMENTS, { name: 'm.txt', content: 'z' });
    act.copyItems([f.id]); act.pasteItems(v.DOWNLOADS); expect(v.findChild(fs(), v.DOWNLOADS, 'm.txt')).toBeTruthy(); expect(fs()[f.id].parentId).toBe(v.DOCUMENTS);
    act.cutItems([f.id]); act.pasteItems(v.PICTURES); expect(fs()[f.id].parentId).toBe(v.PICTURES);
  });
  it('resolves relative, absolute and home paths', () => {
    expect(v.resolvePath(fs(), v.DOCUMENTS, '..')?.id).toBe(v.HOME); expect(v.resolvePath(fs(), v.HOME, 'documents')?.id).toBe(v.DOCUMENTS);
    expect(v.resolvePath(fs(), v.DOCUMENTS, 'C:\\Users')?.kind).toBe('folder'); expect(v.resolvePath(fs(), v.DOCUMENTS, '~')?.id).toBe(v.HOME); expect(v.resolvePath(fs(), v.HOME, 'nope')).toBeNull();
  });
});
