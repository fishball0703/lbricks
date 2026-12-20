'use client';

// Adapted from Bygga's homepage components. MIT, see LICENSE.
import { useLanguage, localizedHref } from '@/lib/i18n';
import { asset } from '@/lib/asset';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import LanguageSelect from '../LanguageSelect';
import { Wordmark } from '../Logo';
import { installed, packMode } from '@/lib/ldraw/bundle';
import { BRAND } from '@/lib/brand';
import { IArrowRight, ISearch, IClose, IFilter, IChevronDown } from '../art/Icons';
import { modelHref, previewPath } from '@/lib/model-catalog';
import { LEGO_MODELS, ORIGINAL_MODELS, PRODUCT_THEMES, PRODUCT_YEARS, PIECE_RANGES, PRODUCT_SORTS, getProducts, normalizeProductFilters, type ProductFilters } from '@/lib/product-catalog';
import Copyright from '../Copyright';
import HeroStage from './HeroStage';
import { ProductCard } from './Sections';

export default function Home({ query, category, year = 'all', pieces = 'all', sort = 'year-desc', snapshot = false }: ProductFilters & {snapshot?:boolean}) {
  const { t, locale } = useLanguage();
  useEffect(() => { performance.mark("brickly-home-ready"); }, []);
  useEffect(() => { document.title = `${t(BRAND.name)} · ${t("交互拼搭指南")}`; }, [t]);
  const incoming = JSON.stringify([query, category, year, pieces, sort]);
  const [previous, setPrevious] = useState(incoming);
  const [filters, setFilters] = useState(() => normalizeProductFilters({ query, category, year, pieces, sort }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  if (previous !== incoming) {
    setPrevious(incoming);
    setFilters(normalizeProductFilters({ query, category, year, pieces, sort }));
  }
  const lite = packMode() && packMode() !== 'all';
  const [onlyLocal, setOnlyLocal] = useState(false);
  const results = getProducts(filters);
  const products = onlyLocal ? results.filter(model=>installed(model.id)) : results;
  const pageKey=JSON.stringify([filters,onlyLocal]);
  const [page,setPage]=useState({key:pageKey,count:24});
  const shown=products.slice(0,snapshot?6:page.key===pageKey?page.count:24);
  const selectedTheme = PRODUCT_THEMES.find(theme => theme.id === filters.category);
  const selectedRange = PIECE_RANGES.find(range => range.id === filters.pieces)!;
  const activeCount = Number(Boolean(filters.query.trim())) + Number(filters.category !== 'all') + Number(filters.year !== 'all') + Number(filters.pieces !== 'all');
  const canReset = onlyLocal || activeCount > 0 || filters.sort !== 'year-desc';

  function focusProducts(scroll = true) {
    requestAnimationFrame(() => {
      if (scroll) heading.current?.scrollIntoView({ behavior: 'instant', block: 'start' });
      heading.current?.focus({ preventScroll: true });
    });
  }
  function update(patch: Partial<ProductFilters>, scroll = false) {
    const next = normalizeProductFilters({ ...filters, ...patch });
    setFilters(next);
    const params = new URLSearchParams();
    if (next.query.trim()) params.set('q', next.query);
    if (next.category !== 'all') params.set('category', next.category);
    if (next.year !== 'all') params.set('year', next.year);
    if (next.pieces !== 'all') params.set('pieces', next.pieces);
    if (next.sort !== 'year-desc') params.set('sort', next.sort);
    try { window.history.replaceState(null, '', asset(localizedHref(`/${params.size ? '?' + params.toString() : ''}#models`, locale))); }
    catch { /* Keep the complete catalog usable when a containing preview blocks URL writes. */ }
    if (scroll) focusProducts();
  }
  function clearAll(scroll = false) {
    setOnlyLocal(false);
    update({ query: '', category: 'all', year: 'all', pieces: 'all', sort: 'year-desc' }, scroll);
    if (!scroll) focusProducts(false);
  }
  function removeFilter(patch: Partial<ProductFilters>) {
    update(patch);
    focusProducts(false);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    focusProducts();
  }

  return <div className="site brick-home product-home" data-snapshot={snapshot || undefined}>
    <a className="home-skip" href="#main">{t("跳到主要内容")}</a>
    <header className="site-head"><div className="home-container catalog-header">
      <Link href={localizedHref("/", locale)} className="logo" aria-label={t(BRAND.homeLabel)}><Wordmark/></Link>
      <nav className="site-nav" aria-label={t("主导航")}><a href="#models" className="nav-link" onClick={event => { event.preventDefault(); clearAll(true); }}>{t("全部套装")} <span className="nav-count">{LEGO_MODELS.length}</span></a><a href="#themes" className="nav-link">{t("主题分类")}</a><a href="#how" className="nav-link studio-how">{t("拼搭指南")}</a><Link className="nav-link studio-open" href={localizedHref("/?studio=1",locale)} prefetch={false}>{t("导入模型")}</Link></nav>
      <form className="catalog-header-search" role="search" aria-label={t("搜索乐高套装")} onSubmit={submit}><label htmlFor="product-search">{t("搜索套装")}</label><div className="search-box"><ISearch className="od-icon"/><input ref={searchInput} id="product-search" name="q" type="search" value={filters.query} onChange={event => update({ query: event.target.value })} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); focusProducts(); } }} placeholder={t("名称或套装编号")} autoComplete="off" enterKeyHint="search"/>{filters.query && <button type="button" className="search-clear" aria-label={t("清空搜索")} onClick={() => { update({ query: '' }); searchInput.current?.focus(); }}><IClose className="od-icon"/></button>}<button className="search-submit" type="button" aria-label={t("查看搜索结果")} onClick={() => focusProducts()}><IArrowRight className="od-icon"/></button></div></form>
      <LanguageSelect />
    </div></header>

    <main id="main" tabIndex={-1}>
      <div className="home-container catalog-feature-wrap"><HeroStage snapshot={snapshot}/></div>
      <section className="home-container theme-section" id="themes" aria-labelledby="themes-title"><div className="section-heading"><h2 id="themes-title">{t("按主题，发现下一套。")}</h2><span>{t("{0} 个主题", PRODUCT_THEMES.length)}</span></div><div className="theme-grid">
        {PRODUCT_THEMES.map(theme => <button type="button" key={theme.id} className={'theme-card' + (filters.category === theme.id ? ' is-selected' : '')} aria-pressed={filters.category === theme.id} onClick={() => update({ category: theme.id, query: '', year: 'all', pieces: 'all' }, true)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewPath(theme.image)} alt="" width={1080} height={780} loading="lazy" decoding="async"/><span className="theme-card-copy"><strong>{t(theme.label)}</strong><span>{t("{0} 款套装", LEGO_MODELS.filter(model => model.category === theme.id).length)}</span></span><IArrowRight className="od-icon"/>
        </button>)}
      </div></section>

      <section className="home-container catalog-section" id="models" aria-labelledby="catalog-title">
        <div className="catalog-section-heading"><div><p className="home-kicker">{t("LEGO 套装目录")}</p><h2 ref={heading} tabIndex={-1} id="catalog-title">{selectedTheme ? t(selectedTheme.label) : t("全部乐高套装")}</h2><p>{t("找到你的套装，打开可以旋转、暂停和重播的拼搭指南。")}</p></div><span className="catalog-result-count" role="status" aria-live="polite" aria-atomic="true">{t("找到 {0} 款套装", products.length)}</span></div>
        {lite && <div className="starter-note"><span>{t("轻量版内含 5 款套装和原创小屋。将 library.brk 放入 release 文件夹并重启，即可打开完整模型库。")}</span>
          <button type="button" className="catalog-button catalog-button-outline" aria-pressed={onlyLocal} onClick={()=>setOnlyLocal(!onlyLocal)}>{onlyLocal?t("显示全部套装"):t("只看已安装")}</button>
        </div>}
        <div className="catalog-layout">
          <aside className="catalog-filters" aria-label={t("套装筛选")}>
            <div className="desktop-filter-heading"><h3>{t("筛选套装")}</h3><IFilter className="od-icon"/></div>
            <button type="button" className="mobile-filter-trigger" aria-expanded={filtersOpen} aria-controls="product-filter-fields" onClick={() => setFiltersOpen(open => !open)}><IFilter className="od-icon"/><span>{t("筛选套装")}{activeCount > 0 ? `（${activeCount}）` : ''}</span><IChevronDown className="od-icon"/></button>
            <div className={'filter-fields' + (filtersOpen ? ' is-open' : '')} id="product-filter-fields">
              <fieldset className="filter-group"><legend>{t("产品主题")}</legend><div className="filter-choices"><label className="filter-choice"><input type="radio" name="product-theme" checked={filters.category === 'all'} onChange={() => update({ category: 'all' })}/><span>{t("全部套装")}</span><span className="filter-choice-count">{LEGO_MODELS.length}</span></label>{PRODUCT_THEMES.map(theme => <label key={theme.id} className="filter-choice"><input type="radio" name="product-theme" checked={filters.category === theme.id} onChange={() => update({ category: theme.id })}/><span>{t(theme.label)}</span><span className="filter-choice-count">{LEGO_MODELS.filter(model => model.category === theme.id).length}</span></label>)}</div></fieldset>
              <div className="filter-group"><label className="filter-label" htmlFor="product-year">{t("发行年份")}</label><select id="product-year" value={filters.year} onChange={event => update({ year: event.target.value })}><option value="all">{t("全部年份")}</option>{PRODUCT_YEARS.map(value => <option key={value} value={String(value)}>{value} {t("年")}</option>)}</select></div>
              <fieldset className="filter-group"><legend>{t("教程零件数")}</legend><div className="filter-choices">{PIECE_RANGES.map(range => <label key={range.id} className="filter-choice"><input type="radio" name="product-pieces" checked={filters.pieces === range.id} onChange={() => update({ pieces: range.id })}/><span>{t(range.label)}</span></label>)}</div></fieldset>
              <button type="button" className="filter-reset" disabled={!canReset} onClick={() => clearAll()}>{t("重置全部筛选")}</button>
              <button type="button" className="mobile-filter-apply" onClick={() => { setFiltersOpen(false); focusProducts(); }}>{t("查看 {0} 款套装", products.length)} <IArrowRight className="od-icon"/></button>
            </div>
          </aside>

          <div className="catalog-content"><div className="catalog-toolbar"><span>{t("共 {0} 款套装可浏览", LEGO_MODELS.length)}</span><label className="catalog-sort" htmlFor="product-sort"><span>{t("排序")}</span><select id="product-sort" value={filters.sort} onChange={event => update({ sort: event.target.value })}>{PRODUCT_SORTS.map(option => <option key={option.id} value={option.id}>{t(option.label)}</option>)}</select></label></div>
            {activeCount > 0 && <div className="active-filters" aria-label={t("当前筛选条件")}>
              {filters.query.trim() && <button type="button" onClick={() => removeFilter({ query: '' })} aria-label={t("移除搜索条件 {0}", filters.query)}><span>{t("搜索：")}{filters.query}</span><IClose className="od-icon"/></button>}
              {selectedTheme && <button type="button" onClick={() => removeFilter({ category: 'all' })} aria-label={t("移除{0}筛选", t(selectedTheme.label))}><span>{t(selectedTheme.label)}</span><IClose className="od-icon"/></button>}
              {filters.year !== 'all' && <button type="button" onClick={() => removeFilter({ year: 'all' })} aria-label={t("移除{0}年份筛选", filters.year)}><span>{filters.year} {t("年")}</span><IClose className="od-icon"/></button>}
              {filters.pieces !== 'all' && <button type="button" onClick={() => removeFilter({ pieces: 'all' })} aria-label={t("移除{0}筛选", t(selectedRange.label))}><span>{t(selectedRange.label)}</span><IClose className="od-icon"/></button>}
            </div>}
            {products.length > 0 ? <div className="pgrid">{shown.map(model => <ProductCard key={model.id} model={model}/>)}</div> : <div className="catalog-empty"><ISearch className="od-icon"/><h3>{t("暂时没有匹配的套装")}</h3><p>{t("试试其他名称或套装编号，也可以减少筛选条件，重新看看全部套装。")}</p><button type="button" className="catalog-button" onClick={() => clearAll()}>{t("查看全部套装")} <IArrowRight className="od-icon"/></button></div>}
            {shown.length<products.length&&<button type="button" className="catalog-button catalog-button-outline" onClick={()=>setPage({key:pageKey,count:shown.length+24})}>{t("再显示 24 款 ({0} / {1})", shown.length, products.length)}</button>}
          </div>
        </div>
      </section>

      <section className="original-section" id="original" aria-labelledby="original-title"><div className="home-container"><div className="section-heading"><h2 id="original-title">{t("原创拼搭，也有一席之地。")}</h2><span>{t("独立设计，单独收藏。")}</span></div>{ORIGINAL_MODELS.map(model => <div className="original-card" key={model.id}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={previewPath(model.id)} alt={t("{0}原创模型", t(model.name))} width={1080} height={780} loading="lazy" decoding="async"/><div className="original-copy"><span className="original-label">{t(BRAND.name)} {t("原创")}</span><h3>{t(model.name)}</h3><p>{t("{0} 块积木，{1} 步原创教程。", model.parts, model.steps)}</p></div><Link href={localizedHref(modelHref(model.id), locale)} className="catalog-button catalog-button-outline" prefetch={false}>{t("查看原创指南")} <IArrowRight className="od-icon"/></Link>
      </div>)}</div></section>
      <section className="how-section home-container" id="how" aria-labelledby="how-title"><div className="section-heading"><h2 id="how-title">{t("选好套装，然后开始拼搭。")}</h2></div><ol className="catalog-how">{[[t("找到套装"), t("按主题、名称或编号找到想拼的产品。")], [t("核对零件"), t("打开指南，核对零件清单并备齐积木。")], [t("逐步拼搭"), t("旋转查看、暂停重播，按自己的节奏完成。")]].map(([title, text], index) => <li key={title}><span className="how-number">0{index + 1}</span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol><p className="progress-note">{t("当前浏览器自动保存进度，下次打开接着拼。")}</p></section>
    </main>
    <footer className="site-foot"><div className="home-container catalog-footer"><div><Link href={localizedHref("/", locale)} className="logo"><Wordmark/></Link><p>{t("找到喜欢的套装，享受动手的每一步。")}</p></div><div className="catalog-footer-legal"><p>{t("独立社区项目，与 LEGO 集团没有隶属关系。")}</p><Copyright/></div></div></footer>
  </div>;
}
