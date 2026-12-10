// The prototype ran on one page, so its share links live after the # where the server never sees them:
// "#p.<postId>.<handle>" now, "#/p/<postId>?from=<handle>" in older links. Both open /p/<postId>?from=<handle>.
const ID = '[0-9a-fA-F-]{36}';
const HANDLE = '[a-z0-9_]{1,20}';
const NEWER = new RegExp(`^#p\\.(${ID})(?:\\.(${HANDLE}))?$`);
const OLDER = new RegExp(`^#/p/(${ID})(?:\\?from=(${HANDLE}))?$`);

/** The app's address for a shared-post link's #part, or null if it isn't one */
export function sharedPostPath(hash) {
	const m = String(hash || '').match(NEWER) || String(hash || '').match(OLDER);
	if (!m) return null;
	return `/p/${m[1].toLowerCase()}${m[2] ? `?from=${m[2]}` : ''}`;
}

/** The link to share a post, in the newer form */
export const shareLink = (origin, postId, handle) => `${origin}/#p.${postId}.${handle}`;
