import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sharedPostPath, shareLink } from '../src/lib/share-links.js';

const id = '3f2b8c1e-4d5a-4b6c-9e7f-0a1b2c3d4e5f';

test('newer and older shared-post links open the same page', () => {
	assert.equal(sharedPostPath(`#p.${id}.marcust`), `/p/${id}?from=marcust`);
	assert.equal(sharedPostPath(`#/p/${id}?from=marcust`), `/p/${id}?from=marcust`);
	assert.equal(sharedPostPath(`#p.${id}`), `/p/${id}`);
	assert.equal(sharedPostPath(`#p.${id.toUpperCase()}.marcust`), `/p/${id}?from=marcust`);
});

test('anything else is not a shared-post link', () => {
	for (const h of ['', '#', '#top', '#p.123.marcust', `#p.${id}.Marcus T`, `#p.${id}.marcust/../x`, `#/p/${id}?from=x&y=1`, `#//evil.example/p/${id}`]) {
		assert.equal(sharedPostPath(h), null, h);
	}
});

test('share links use the newer form', () => {
	assert.equal(shareLink('https://kingdomconnect.app', id, 'marcust'), `https://kingdomconnect.app/#p.${id}.marcust`);
});
