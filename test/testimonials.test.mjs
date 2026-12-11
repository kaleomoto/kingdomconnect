// Testimonials, prayer requests and the Today row (file 11)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, readMigrations } from '../src/lib/server/db.js';
import { prepareDatabase } from '../src/lib/server/app.js';
import { signUp, createOrganization, setOrgRole } from '../src/lib/server/accounts.js';
import { block } from '../src/lib/server/safety.js';
import { goLive } from '../src/lib/server/churches.js';
import {
	deleteTestimonial, pinTestimonial, replyToTestimonial, testimonialsFor, unpinTestimonial, writeTestimonial
} from '../src/lib/server/testimonials.js';
import { prayFor, removePrayer, sharePrayer, todayRow } from '../src/lib/server/today.js';

let db, n = 0;
const person = async (name, plan = 'free') => {
	const handle = `t${++n}_${name.toLowerCase().replace(/\W/g, '')}`.slice(0, 20);
	const { accountId } = await signUp(db, { name, handle, email: `${handle}@example.com`, password: 'password123' });
	await db.query(`update accounts set plan = $2 where id = $1`, [accountId, plan]);
	return { id: accountId, handle, name };
};
const me = (p) => ({ type: 'person', id: p.id });
const refused = (code) => (e) => e.code === code;

before(async () => { db = await prepareDatabase(await openDatabase({ dataDir: 'memory' }), await readMigrations()); });
after(() => db.close());

test('writing, marking, replying and the rules for deleting', async () => {
	const [ana, ben] = [await person('Ana'), await person('Ben')];
	await assert.rejects(writeTestimonial(db, { authorId: ana.id, target: me(ana), content: 'I am great' }), refused('own'));
	await assert.rejects(writeTestimonial(db, { authorId: ana.id, target: me(ben), content: 'What bullshit' }), refused('filtered'));
	await assert.rejects(writeTestimonial(db, { authorId: ana.id, target: me(ben), content: '   ' }), refused('empty'));
	const { id } = await writeTestimonial(db, { authorId: ana.id, target: me(ben), content: 'Ben helped me move.', sentiment: 'favorable' });
	await replyToTestimonial(db, { authorId: ben.id, testimonialId: id, content: 'Any time!' });
	const t = await testimonialsFor(db, { target: me(ben), viewerId: ben.id });
	assert.equal(t.list[0].sentiment, 'favorable');
	assert.deepEqual(t.list[0].replies.map((r) => r.content), ['Any time!']);
	assert.equal(t.isOwner, true);
	assert.equal(t.canWrite, false);
	// The owner can't delete it for 6 months; the writer can any time
	await assert.rejects(deleteTestimonial(db, { actorId: ben.id, testimonialId: id }), refused('forbidden'));
	await deleteTestimonial(db, { actorId: ben.id, testimonialId: id, now: Date.now() + 181 * 86_400_000 });
	assert.equal((await testimonialsFor(db, { target: me(ben), viewerId: ana.id })).list.length, 0);
	const again = await writeTestimonial(db, { authorId: ana.id, target: me(ben), content: 'Still grateful.' });
	await deleteTestimonial(db, { actorId: ana.id, testimonialId: again.id });
	// A testimonial notifies the person it's about
	const notes = (await db.query(`select kind from notifications where recipient_id = $1`, [ben.id])).rows.map((r) => r.kind);
	assert.ok(notes.includes('testimonial'));
});

test('pins follow the owner’s plan: Free 0, Pro 1, Pro+ 3; pinned ones show first', async () => {
	for (const [plan, limit] of [['free', 0], ['basic', 1], ['pro', 3]]) {
		const owner = await person(`Owner ${plan}`, plan);
		const ids = [];
		for (let i = 0; i < 4; i++) ids.push((await writeTestimonial(db, { authorId: (await person(`Fan ${i}`)).id, target: me(owner), content: `Testimonial ${i}` })).id);
		for (const id of ids.slice(0, limit)) assert.equal((await pinTestimonial(db, { actorId: owner.id, testimonialId: id })).message, 'Testimonial pinned!');
		await assert.rejects(pinTestimonial(db, { actorId: owner.id, testimonialId: ids[limit] }), refused(limit === 0 ? 'upgrade' : 'full'));
		const t = await testimonialsFor(db, { target: me(owner), viewerId: owner.id });
		assert.equal(t.limit, limit);
		assert.equal(t.pinned, limit);
		if (limit) {
			assert.equal(t.list[0].id, ids[0], 'the first pin shows first');
			await unpinTestimonial(db, { actorId: owner.id, testimonialId: ids[0] });
			await pinTestimonial(db, { actorId: owner.id, testimonialId: ids[limit] });
		}
	}
});

test('a church’s pins follow each admin’s own plan; others can’t pin', async () => {
	const [free, plus, member] = [await person('Free Admin'), await person('Plus Admin', 'pro'), await person('Member', 'pro')];
	const orgId = await createOrganization(db, { kind: 'church', name: 'Grace', handle: `gr${++n}`, creatorId: free.id });
	await setOrgRole(db, { byId: free.id, orgId, accountId: plus.id, role: 'admin' });
	const { id } = await writeTestimonial(db, { authorId: member.id, target: { type: 'church', id: orgId }, content: 'A loving church.' });
	await assert.rejects(writeTestimonial(db, { authorId: plus.id, target: { type: 'church', id: orgId }, content: 'We are good' }), refused('own'));
	await assert.rejects(pinTestimonial(db, { actorId: free.id, testimonialId: id }), refused('upgrade'));
	await assert.rejects(pinTestimonial(db, { actorId: member.id, testimonialId: id }), refused('forbidden'));
	await pinTestimonial(db, { actorId: plus.id, testimonialId: id });
	assert.equal((await testimonialsFor(db, { target: { type: 'church', id: orgId }, viewerId: plus.id })).limit, 3);
});

test('prayer requests: 5 to 280 characters, 24 hours, praying once, removing', async () => {
	const [ana, ben, cy] = [await person('Ana P.'), await person('Ben P.'), await person('Cy P.')];
	await assert.rejects(sharePrayer(db, { authorId: ana.id, text: 'abc' }), refused('too_short'));
	await assert.rejects(sharePrayer(db, { authorId: ana.id, text: 'x'.repeat(281) }), refused('too_long'));
	assert.equal((await sharePrayer(db, { authorId: ana.id, text: 'x'.repeat(280) })).message, '🙏 Shared for 24 hours');
	const { id } = await sharePrayer(db, { authorId: ana.id, text: 'Pray for my surgery' });
	const anon = await sharePrayer(db, { authorId: ben.id, text: 'Pray for my marriage', anonymous: true });
	assert.equal((await prayFor(db, { actorId: ben.id, requestId: id })).message, '🙏 Prayed — Ana will see you prayed');
	await prayFor(db, { actorId: ben.id, requestId: id }); // twice counts once
	await assert.rejects(prayFor(db, { actorId: ana.id, requestId: id }), refused('own'));
	const forAna = await todayRow(db, { viewerId: ana.id });
	const mine = forAna.find((i) => i.id === id);
	assert.deepEqual(mine.prayedBy, ['Ben P.']);
	const theirs = forAna.find((i) => i.id === anon.id);
	assert.equal(theirs.label, 'Anonymous');
	assert.equal(theirs.author, null);
	assert.ok(!JSON.stringify(theirs).includes('Ben'), 'nothing names the anonymous author');
	// Only the author sees who prayed
	assert.deepEqual((await todayRow(db, { viewerId: cy.id })).find((i) => i.id === id).prayedBy, []);
	await assert.rejects(removePrayer(db, { actorId: ben.id, requestId: id }), refused('forbidden'));
	assert.equal((await removePrayer(db, { actorId: ana.id, requestId: id })).message, 'Prayer request removed');
	const later = await todayRow(db, { viewerId: cy.id, now: Date.now() + 25 * 3600_000 });
	assert.equal(later.filter((i) => i.kind === 'prayer').length, 0, 'gone after 24 hours');
	// Blocked members' requests don't show
	await block(db, { meId: cy.id, type: 'person', id: ben.id });
	assert.ok(!(await todayRow(db, { viewerId: cy.id })).some((i) => i.id === anon.id));
});

test('the Today row puts live churches first and my prayers before others’', async () => {
	const [viewer, pastor, other] = [await person('Viewer'), await person('Pastor'), await person('Other')];
	await db.query(`update prayer_requests set removed_at = now()`);
	const orgId = await createOrganization(db, { kind: 'church', name: 'Live Church', handle: `lc${++n}`, creatorId: pastor.id });
	await sharePrayer(db, { authorId: other.id, text: 'Pray for rain' });
	await sharePrayer(db, { authorId: viewer.id, text: 'Pray for peace' });
	await goLive(db, { actorId: pastor.id, orgId, streamUrl: 'https://youtube.com/live/x' });
	const row = await todayRow(db, { viewerId: viewer.id });
	const live = row.filter((i) => i.kind === 'live');
	assert.ok(live.some((i) => i.title === 'Live Church'));
	assert.deepEqual(row.slice(live.length).map((i) => [i.kind, i.mine]), [['prayer', true], ['prayer', false]]);
});
