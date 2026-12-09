import { useApp } from '../state/store';
import { useTitle } from '../ui/hooks';
import { href } from '../ui/router';

export function RecipesIndex(_props: { params: URLSearchParams }) {
  useTitle('Recipes · Kitchen Card');
  const recipes = useApp((s) => s.recipes);
  return (
    <>
      <header class="page-head">
        <h1 tabIndex={-1}>Recipes</h1>
      </header>
      <ul>
        {recipes.map((r) => (
          <li key={r.id}>
            <a href={href.recipe(r.id)}>{r.title}</a>
          </li>
        ))}
      </ul>
    </>
  );
}
