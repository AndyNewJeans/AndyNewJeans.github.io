import type { Capture } from '../tour/types'
import { StoryNotes } from '../tour/StoryNotes'
import { footnoteImages, type FootnoteStoryProps as StoryProps } from './tour'

// The close-ups share the full-resolution gallery images. Bounds are in capture pixels.
function Detail({ image, area }: { image: Capture; area: [number, number, number, number] }) {
  const [x, y, width, height] = area
  return (
    <span className="fn-detail" style={{ aspectRatio: width / height }}>
      <img {...image} loading="lazy" alt="" draggable={false}
        style={{ width: image.width / width * 100 + '%', left: -x / width * 100 + '%', top: -y / height * 100 + '%' }} />
    </span>
  )
}

function Compare({ lang, screenButton }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <section className="story-part" data-sec="files">
      <div data-rise="">
        <h2>{zh ? '两个文件名只差一个字母。' : 'The filenames differ by one letter.'}</h2>
        <p className="story-prose">{zh
          ? '我把「比较两份文件」放在项目首页的输入框下方。这里选的是同一份规格书的 A 版和 B 版。也可以在对话里输入 @ 直接指定文件。'
          : 'I put “Compare two files” under the message box on the project home page. Here I picked revisions A and B of the same specification. You can also type @ to name a file in a chat.'}</p>
      </div>
      <div className="fn-compare" data-rise="">
        <button className="fn-ask" {...screenButton('project')}
          aria-label={zh ? '查看项目首页' : 'View the project home page'}>
          <Detail image={footnoteImages.project} area={[451, 253, 788, 179]} />
        </button>
        <svg viewBox="0 0 900 84" fill="none" aria-hidden="true">
          <path d="M481 0C481 53 255 17 255 84M481 0C481 53 645 17 645 84" />
        </svg>
        <button className="fn-files" {...screenButton('files')}
          aria-label={zh ? '查看项目中的两份 PDF' : 'View both PDFs in Project Files'}>
          <Detail image={footnoteImages.files} area={[362, 509, 245, 51]} />
          <Detail image={footnoteImages.files} area={[362, 570, 245, 51]} />
        </button>
      </div>
    </section>
  )
}

function Sources({ lang, screenButton }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <section className="story-part" data-sec="sources">
      <div data-rise="">
        <h2>{zh ? '提前七天，还是十四天？' : 'Seven days or fourteen?'}</h2>
        <p className="story-prose">
          {zh ? '回答里提到了两个期限。我把引用放在数字旁边。点开引用 ' : 'Both numbers appear in the answer. I put a citation beside each one. Follow citation '}
          <button className="fn-link" {...screenButton('overview', 'detail')}
            aria-label={zh ? '放大引用 1 的原文' : 'Zoom in on source 1'}>1</button>
          {zh ? '，就能看到 B 版第 3.3 条的原文，确认检查前要提前 14 天通知。' : ' to see the wording of clause 3.3. Revision B requires 14 days’ notice before the inspection.'}
        </p>
      </div>
      <button className="story-shot fn-source" data-rise=""
        aria-label={zh ? '在原文中查看第 3.3 条' : 'Check clause 3.3 in the source PDF'} {...screenButton('overview')}>
        <img {...footnoteImages.citation} alt="" loading="lazy" />
      </button>
    </section>
  )
}

function Review({ lang, screenButton }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <section className="story-part" data-sec="review">
      <div data-rise="">
        <h2>{zh ? '草稿先留在对话里。' : 'The first draft stays in the chat.'}</h2>
        <p className="story-prose">{zh
          ? '我让助手把对照结果写进 Word 简报。它在独立的沙盒里生成文件，检查文档结构，再把页面渲染出来核对排版。'
          : 'I asked the agent for a one-page Word brief. It creates the file in a sandbox, validates the document structure and renders the page to check the layout.'}</p>
      </div>
      <div className="fn-desk" data-rise="">
        <button className="fn-sheet" {...screenButton('drafts')}
          aria-label={zh ? '查看 Word 简报草稿' : 'Open the Word draft'}>
          <Detail image={footnoteImages.brief} area={[899, 150, 516, 648]} />
        </button>
        <div>
          <h2>{zh ? '保存之前，看看改了什么。' : 'What changed since the last draft?'}</h2>
          <p className="story-prose">{zh
            ? '我把改动清单放在保存按钮上方。审核人可以对照上一版，要求修改，或批准保存到项目。'
            : 'I put the list of edits just above the save button. The reviewer can compare drafts and ask for another edit before the file goes into the shared project.'}</p>
          <button className="story-shot" {...screenButton('review')}
            aria-label={zh ? '查看修改清单和审核操作' : 'Review the proposed file changes'}>
            <Detail image={footnoteImages.approval} area={[884, 610, 546, 280]} />
          </button>
        </div>
      </div>
    </section>
  )
}

export function FootnoteStory({ lang, screenButton }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <>
      <Compare lang={lang} screenButton={screenButton} />
      <Sources lang={lang} screenButton={screenButton} />
      <Review lang={lang} screenButton={screenButton} />
      <section className="story-part fn-history" data-sec="runs">
        <div data-rise="">
          <h2>{zh ? '下周再问一次。' : 'Ask again next week.'}</h2>
          <p className="story-prose">{zh
            ? <>我让同一个问题每周自动运行。记录里的 <b>+1</b> 表示新增一行，<b>~1</b> 表示修改一行，不用打开两份 Excel 来回对照。</>
            : <>I added a schedule so the same comparison can run every week. Here, <b>+1</b> means one new row and <b>~1</b> means one edit. You can see what changed before opening Excel.</>}</p>
        </div>
        <button className="story-shot" data-rise="" {...screenButton('runs')}
          aria-label={zh ? '查看每周运行记录' : 'Inspect the weekly run history'}>
          <Detail image={footnoteImages.runs} area={[462, 488, 366, 225]} />
        </button>
      </section>
      <StoryNotes lang={lang}
        kept={zh
          ? '我把任务进度存在 PostgreSQL 里。即使生成文档时关了标签页，服务器也会继续处理，回来就能接着看。'
          : 'I kept the work on the server. If you close the tab halfway through a draft, the job keeps running. PostgreSQL stores the checkpoints so you can pick up where you left off.'}
        next={zh
          ? '我想把一条来自旧版本的引用放进草稿，看看审阅者要打开多少份文件才能发现它。也许引用旁边就该标明版本。'
          : 'I’d put one outdated source in a draft and watch how a reviewer finds it. If they have to open every citation, I’d try showing the revision beside each number.'}
      />
    </>
  )
}
