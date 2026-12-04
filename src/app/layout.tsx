import type { Metadata } from 'next';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import ChristmasTheme from '@/components/ChristmasTheme';
import './globals.css';

export const metadata: Metadata = {
  title: 'QBank VNU-CEA — Hệ thống Ngân hàng Câu hỏi',
  description: 'Hệ thống Quản lý Ngân hàng Câu hỏi và Thi trực tuyến — Trung tâm Kiểm định chất lượng Giáo dục - Đại học Quốc gia Hà Nội',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
        {/* MathJax 3 — render both LaTeX ($...$, $$...$$, \(...\), \[...\]) and MathML 3.0 (<math>...</math>) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.MathJax = {
  tex: {
    inlineMath: [['$', '$'], ['\\\\(', '\\\\)']],
    displayMath: [['$$', '$$'], ['\\\\[', '\\\\]']],
    processEscapes: true
  },
  options: { skipHtmlTags: ['script','noscript','style','textarea','pre','code'] },
  startup: { typeset: false }
};`
          }}
        />
        <script
          src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"
          async
        />
      </head>
      <body>
        <AntdRegistry>
          {children}
          <ChristmasTheme />
        </AntdRegistry>
      </body>
    </html>
  );
}
