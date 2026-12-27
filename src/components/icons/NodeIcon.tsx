import type { FsNode } from '@/app/systemTypes';
import { useImageUrl } from '@/services/assets';
import { fileType } from '@/services/filesystem';
import { wallpaperThumb } from '@/services/wallpapers';
import { DriveIcon, FileIcon, FolderIcon } from './AppIcons';

/** Icon for any filesystem node; pictures show a live thumbnail. */
export function NodeIcon({ node, size = 32 }: { node: FsNode; size?: number }) {
  const t = fileType(node);
  if (t === 'drive') return <DriveIcon size={size} />;
  if (t === 'folder') return <FolderIcon size={size} variant={node.system ? node.id : undefined} />;
  if (t === 'image' && size >= 28) return <ImageThumb node={node} size={size} />;
  return <FileIcon type={t} size={size} />;
}
function ImageThumb({ node, size }: { node: FsNode; size: number }) {
  const builtin = node.ref?.startsWith('builtin:') ? wallpaperThumb(node.ref.slice(8)) : null;
  const url = useImageUrl(builtin ? undefined : node) ?? null;
  const src = builtin ?? url;
  if (!src) return <FileIcon type="image" size={size} />;
  return <img src={src} alt="" draggable={false} className="node-thumb" style={{ width: size * 1.12, height: size * 0.82 }} />;
}
