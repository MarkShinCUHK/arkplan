import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMeta } from "../page-meta";
import { PlainPage } from "../plain-page";
import { ask, unofficial } from "../site";
import c from "./privacy.module.css";

export const metadata: Metadata = pageMeta({
  title: "개인정보 안내 | 로테크", text: "로테크가 브라우저에 남기는 것과 캐릭터를 조회할 때 보내는 것을 알려 드립니다.", path: "/privacy", card: "home"
});

/* Every line describes what the code does now. Change it together with what is kept (recent.ts, grid-tab.tsx, the theme
   cookie), the servers a page loads from, and before any ad or visitor count goes in. */
const rows: [title: string, text: ReactNode][] = [
  ["받지 않는 것", "회원가입이 없습니다. 이름, 연락처, 결제 정보를 받지 않습니다."],
  ["이 브라우저에만 남는 것", "최근 본 캐릭터 최대 8명(이름, 직업, 전투력, 본 시각), 아크 그리드에 등록한 젬과 코어, 공지를 다시 보지 않겠다는 선택이 남습니다. 브라우저에서 사이트 데이터를 지우면 함께 사라집니다."],
  ["쿠키", "화면 밝기 선택을 1년 동안 기억합니다. 서버를 운영하는 Cloudflare가 자동 접속을 가려내는 쿠키(__cf_bm)를 30분 동안 둡니다."],
  ["캐릭터를 조회할 때", "입력한 캐릭터명으로 로스트아크 전투정보실과 공식 Open API에서 장비, 수집품, 같은 서버의 원정대 캐릭터를 읽습니다. 읽은 캐릭터 정보는 서버에 저장하지 않습니다. 캐릭터명이 주소에 들어가므로 서버 운영 회사의 접속 기록에는 남을 수 있습니다."],
  ["화면 공유와 사진", "젬과 마력 변성을 읽을 때 쓰는 화면과 사진은 브라우저 안에서만 처리하고 서버로 보내지 않습니다."],
  ["다른 회사로 가는 정보", "사이트는 OpenAI와 Cloudflare의 서버에서 운영합니다. 글꼴은 Google에서, 게임 이미지는 스마일게이트에서 바로 불러옵니다. 이때 IP 주소와 브라우저 정보가 각 회사에 전달됩니다."],
  ["광고와 방문 분석", <>지금은 둘 다 없습니다. 광고는 Google 애드센스로 넣을 예정입니다. 그때부터 Google을 비롯한 광고 회사가 쿠키로 이 사이트와 다른 사이트의 방문 기록을 보고 광고를 고릅니다. 맞춤 광고는 <a href="https://adssettings.google.com" target="_blank" rel="noreferrer">Google 광고 설정</a>에서 끌 수 있고, Google이 정보를 쓰는 방법은 <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noreferrer">Google 안내</a>에 있습니다.</>],
  ["문의", <>오류 제보와 문의는 <a href={ask} target="_blank" rel="noreferrer">카카오톡 오픈채팅</a>으로 받습니다. 보낸 내용은 카카오톡 대화로 남고, 이 사이트에는 저장되지 않습니다.</>],
  ["로스트아크와의 관계", unofficial + " 로스트아크의 이름과 이미지에 대한 권리는 스마일게이트에 있습니다."]
];

export default function Privacy() {
  return <PlainPage title="개인정보 안내">
    <dl className={c.rows}>{rows.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>
    <p className={c.since}>2027년 1월 2일부터 적용합니다.</p>
  </PlainPage>;
}
