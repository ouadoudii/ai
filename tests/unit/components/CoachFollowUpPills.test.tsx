import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CoachFollowUpPills } from '../../../src/components/CoachFollowUpPills';

describe('CoachFollowUpPills', () => {
  it('renders bounded optional follow-ups as buttons', () => {
    const suggestions = ['Why did this happen?', 'What can I try next?', 'What do my entries show?', 'extra'];
    const html = renderToStaticMarkup(<CoachFollowUpPills suggestions={suggestions} onPrefill={vi.fn()} />);
    expect(html).toContain('data-testid="cary-contextual-followups"');
    expect(html).toContain(suggestions[0]);
    expect(html).toContain(suggestions[2]);
    expect(html).not.toContain('extra');
    expect((html.match(/<button/g) ?? []).length).toBe(3);
  });

  it('preserves mixed-script suggestions and lets their text set the direction', () => {
    const suggestions = ['Why might بيض مسلوق + pain complet matter?', 'ما رأيك في pain complet؟'];
    const html = renderToStaticMarkup(<CoachFollowUpPills suggestions={suggestions} onPrefill={vi.fn()} />);
    for (const suggestion of suggestions) expect(html).toContain(suggestion);
    expect(html.match(/dir="auto"/g)).toHaveLength(2);
  });

  it('renders nothing when Cary has no safe follow-ups', () => {
    expect(renderToStaticMarkup(<CoachFollowUpPills suggestions={[]} onPrefill={vi.fn()} />)).toBe('');
  });
});
