import { clearBrowserSessionData } from './auth.service';

describe('clearBrowserSessionData', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('removes confidential data and keeps UI preferences', () => {
    localStorage.setItem('SIGNUP_DATA', 'signup-token');
    localStorage.setItem('SIGNUP_EMAIL', 'someone@example.com');
    localStorage.setItem('CONFLUENCE_TOKEN', 'confluence-token');
    localStorage.setItem('agentic-rag-widget-cache', '{}');
    localStorage.setItem('nuclia.chat.history', '[]');
    localStorage.setItem('nuclia.chat.history.widget-1', '[]');
    localStorage.setItem('nuclia.chat.history.widget-2', '[]');
    localStorage.setItem('NUCLIA_USER_LOCALE', 'en');
    localStorage.setItem('RESOURCE_LIST_PREFERENCES', '{}');

    clearBrowserSessionData();

    expect(localStorage.getItem('SIGNUP_DATA')).toBeNull();
    expect(localStorage.getItem('SIGNUP_EMAIL')).toBeNull();
    expect(localStorage.getItem('CONFLUENCE_TOKEN')).toBeNull();
    expect(localStorage.getItem('agentic-rag-widget-cache')).toBeNull();
    expect(localStorage.getItem('nuclia.chat.history')).toBeNull();
    expect(localStorage.getItem('nuclia.chat.history.widget-1')).toBeNull();
    expect(localStorage.getItem('nuclia.chat.history.widget-2')).toBeNull();
    expect(localStorage.getItem('NUCLIA_USER_LOCALE')).toBe('en');
    expect(localStorage.getItem('RESOURCE_LIST_PREFERENCES')).toBe('{}');
  });
});
