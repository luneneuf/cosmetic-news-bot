// Google Apps Script 「cosmetic-news-bot trigger」 프로젝트의 Code.gs 사본.
// GitHub cron이 몇 시간씩 밀려서, 이 스크립트가 15분마다 시간 기반 트리거로
// workflow_dispatch를 보낸다. 실제 스크립트 1번 줄에는
//   const GITHUB_PAT = '...';
// 가 있고, 토큰은 저장소에 두지 않으므로 이 사본에서는 그 줄을 뺐다.

const REPO = 'luneneuf/cosmetic-news-bot';
// 아침 브리핑 dispatch 시간창 (KST, [시작, 마감) 시).
// 브리핑 워크플로가 "오늘 이미 게시"면 건너뛰므로 여러 번 보내도 게시는 1회.
const BRIEFING_START_HOUR = 8;
const BRIEFING_END_HOUR = 12;
const MAX_ATTEMPTS = 3;

function triggerWorkflow() {
  const errors = [];
  dispatch_('cosmetic-news-bot.yml', errors);
  const hour = Number(Utilities.formatDate(new Date(), 'Asia/Seoul', 'H'));
  if (hour >= BRIEFING_START_HOUR && hour < BRIEFING_END_HOUR) {
    dispatch_('morning-briefing.yml', errors);
  }
  // 둘 다 시도한 뒤에만 실패를 던진다 → Google 실패 알림 메일
  if (errors.length) throw new Error(errors.join(' / '));
}

function dispatch_(workflowFile, errors) {
  const url = 'https://api.github.com/repos/' + REPO +
      '/actions/workflows/' + workflowFile + '/dispatches';
  const options = {
    method: 'post',
    headers: {
      'Authorization': 'Bearer ' + GITHUB_PAT,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    payload: JSON.stringify({ ref: 'main' }),
    muteHttpExceptions: true,
  };
  let last = '';
  for (let i = 1; i <= MAX_ATTEMPTS; i++) {
    try {
      const r = UrlFetchApp.fetch(url, options);
      const code = r.getResponseCode();
      if (code === 204) {
        console.log(workflowFile + ': ok (시도 ' + i + ')');
        return;
      }
      last = workflowFile + ': HTTP ' + code + ' ' + r.getContentText();
      // 401·403·404·422 등은 다시 보내도 같다 (토큰 만료·권한 문제)
      if (code < 500 && code !== 429) break;
    } catch (e) {
      // "Address unavailable" 같은 일시 네트워크 오류
      last = workflowFile + ': ' + e;
    }
    console.warn('시도 ' + i + ' 실패 — ' + last);
    if (i < MAX_ATTEMPTS) Utilities.sleep(5000 * i);
  }
  errors.push(last);
}
