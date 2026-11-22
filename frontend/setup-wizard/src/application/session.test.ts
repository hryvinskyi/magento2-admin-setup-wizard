/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RequestError } from '@hryvinskyi/admin-ui';
import { createSessionSource, type Session } from './session.ts';

const sessionWith = (formKey: string): Session => ({
    formKey,
    endpoints: { save: `https://admin.test/save/${formKey}/`, session: 'https://admin.test/session/', items: new Map() },
    links: { advanced: new Map(), close: new Map() },
});

const signal = new AbortController().signal;

describe('session source', () => {
    it('replaces the session with what the reader answers, counting each replacement and telling the listeners', async () => {
        const seen: Session[] = [];
        const source = createSessionSource(sessionWith('first'), (current) => {
            seen.push(current);
            return Promise.resolve(sessionWith('second'));
        });
        let told = 0;
        const unsubscribe = source.subscribe(() => void told++);

        assert.equal((await source.refresh(signal)).formKey, 'second');
        assert.deepEqual([source.current().formKey, source.revision(), told], ['second', 1, 1]);
        assert.deepEqual(seen.map((session) => session.formKey), ['first'], 'the reader starts from the current session');

        unsubscribe();
        await source.refresh(signal);
        assert.deepEqual([source.revision(), told], [2, 1]);
    });

    it('keeps the current session when the server cannot answer yet, and rejects with why', async () => {
        const source = createSessionSource(sessionWith('first'), () => Promise.reject(new RequestError('expired')));

        await assert.rejects(source.refresh(signal), (error: unknown) => error instanceof RequestError && error.kind === 'expired');
        assert.deepEqual([source.current().formKey, source.revision()], ['first', 0]);
    });
});
