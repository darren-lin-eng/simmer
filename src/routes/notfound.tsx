import { href } from '../ui/router';
import { useTitle } from '../ui/hooks';

export function NotFound() {
  useTitle('Not found · Kitchen Card');
  return (
    <div class="not-found">
      <h1 tabIndex={-1}>No recipe at this address</h1>
      <p>
        <a href={href.recipes()}>Go to Recipes</a>
      </p>
    </div>
  );
}
